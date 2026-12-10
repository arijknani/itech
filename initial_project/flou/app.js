const search = document.querySelector('#search');
const filters = [...document.querySelectorAll('[data-category]')];
const grid = document.querySelector('#recipe-grid');
const catalog = document.querySelector('#recettes');
const catalogTitle = document.querySelector('#catalog-title');
const resultCount = document.querySelector('#result-count');
const emptyState = document.querySelector('#empty-state');
const emptyAction = document.querySelector('#empty-action');
const dialog = document.querySelector('#recipe-dialog');
const detailFavorite = document.querySelector('#detail-favorite');
const ingredientList = document.querySelector('#ingredient-list');
const portionOutput = document.querySelector('#portions');
const lessPortions = document.querySelector('#less-portions');
const morePortions = document.querySelector('#more-portions');
const recipeById = new Map(recipes.map(recipe => [recipe.id, recipe]));
const storageKey = 'flou-favoris';
const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const favoriteIds = new Set(readFavorites());

let category = 'all';
let favoritesView = false;
let openRecipe = null;
let recipeTrigger = null;
let portions = 0;

function readFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return Array.isArray(saved) ? saved.filter(id => recipeById.has(id)) : [];
  } catch {
    return [];
  }
}

function writeFavorites() {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...favoriteIds]));
  } catch {
    // The current page can still keep favorites in memory.
  }
}

function normalizeText(text) {
  return text.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function matchesCategory(recipe) {
  if (category === 'quick') return recipe.minutes <= 25;
  if (category === 'vegetarian') return recipe.category !== 'dessert';
  return category === 'all' || recipe.category === category;
}

function photoAttributes(recipe) {
  if (!recipe.photo) return 'data-hero';
  const [x, y] = recipe.photo;
  return `style="--photo-x: ${x}%; --photo-y: ${y}%"`;
}

function paintFavorite(button, recipe) {
  const saved = favoriteIds.has(recipe.id);
  button.dataset.favorite = recipe.id;
  button.textContent = saved ? '♥' : '♡';
  button.setAttribute('aria-pressed', String(saved));
  button.setAttribute('aria-label', `${recipe.title} — favoris`);
  button.title = saved ? 'Retirer des favoris' : 'Ajouter aux favoris';
}

function renderCatalog() {
  const words = normalizeText(search.value).trim().split(/\s+/).filter(Boolean);
  const visibleRecipes = recipes.filter(recipe => {
    if (favoritesView && !favoriteIds.has(recipe.id)) return false;
    if (!matchesCategory(recipe)) return false;
    const searchable = normalizeText([
      recipe.title, recipe.description, ...recipe.ingredients.map(([, ingredient]) => ingredient),
    ].join(' '));
    return words.every(word => searchable.includes(word));
  });

  grid.innerHTML = visibleRecipes.map(recipe => `
    <article class="recipe-card">
      <button class="recipe-open" type="button" data-recipe="${recipe.id}" aria-labelledby="title-${recipe.id}">
        <span class="recipe-photo" ${photoAttributes(recipe)} aria-hidden="true"></span>
        <span class="recipe-body">
          <span class="recipe-category" data-type="${recipe.category}">${cuisines[recipe.category]}</span>
          <span class="recipe-title" id="title-${recipe.id}" role="heading" aria-level="3">${recipe.title}</span>
          <span class="recipe-time"><span class="clock-icon" aria-hidden="true"></span>${recipe.minutes} min</span>
        </span>
      </button>
      <button class="icon-button favorite-button" type="button" data-favorite="${recipe.id}"></button>
    </article>
  `).join('');
  grid.querySelectorAll('[data-favorite]').forEach(button => paintFavorite(button, recipeById.get(button.dataset.favorite)));

  const count = visibleRecipes.length;
  resultCount.textContent = `${count} recette${count === 1 ? '' : 's'}`;
  emptyState.hidden = count > 0;
  if (count === 0) {
    const noFavorites = favoritesView && favoriteIds.size === 0;
    document.querySelector('#empty-title').textContent = noFavorites ? 'Ton carnet est encore vide' : 'Aucune recette trouvée';
    document.querySelector('#empty-description').textContent = noFavorites
      ? 'Clique sur le cœur d’une recette pour la garder ici.'
      : 'Essaie un autre ingrédient ou affiche la liste complète.';
    emptyAction.textContent = noFavorites ? 'Explorer les recettes' : 'Effacer les filtres';
  }
}

function setCategory(nextCategory) {
  category = nextCategory;
  filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.category === category)));
}

function updateLocation(focusCatalog = false) {
  const page = { '#recettes': 'recipes', '#favoris': 'favorites' }[location.hash] || 'home';
  const showingFavorites = page === 'favorites';
  if (showingFavorites !== favoritesView) {
    favoritesView = showingFavorites;
    search.value = '';
    setCategory('all');
    catalogTitle.textContent = favoritesView ? 'Mes recettes favorites' : 'Qu’est-ce qu’on mange ?';
    renderCatalog();
  }

  document.querySelectorAll('.site-nav [data-go], .favorites-link').forEach(link => {
    if (link.dataset.go === page) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });

  if (page !== 'home') {
    if (focusCatalog) catalogTitle.focus({ preventScroll: true });
    catalog.scrollIntoView({ block: 'start' });
  } else if (focusCatalog) {
    window.scrollTo({ top: 0 });
  }
}

function navigate(hash) {
  if (location.hash !== hash) history.pushState(null, '', hash);
  updateLocation(true);
}

function changeFavorite(button) {
  const recipe = recipeById.get(button.dataset.favorite);
  if (favoriteIds.has(recipe.id)) favoriteIds.delete(recipe.id);
  else favoriteIds.add(recipe.id);
  writeFavorites();
  document.querySelectorAll(`[data-favorite="${recipe.id}"]`).forEach(control => paintFavorite(control, recipe));

  if (favoritesView) {
    renderCatalog();
    if (!dialog.open) {
      const currentButton = grid.querySelector(`[data-favorite="${recipe.id}"]`);
      (currentButton || grid.querySelector('button') || emptyAction).focus({ preventScroll: true });
    }
  }
}

function updatePortions() {
  const ratio = portions / openRecipe.servings;
  portionOutput.textContent = `${portions} portion${portions === 1 ? '' : 's'}`;
  lessPortions.disabled = portions <= 1;
  morePortions.disabled = portions >= 12;
  ingredientList.querySelectorAll('label span').forEach((label, index) => {
    const [quantity, ingredient] = openRecipe.ingredients[index];
    label.textContent = quantity === null ? ingredient : `${numberFormat.format(quantity * ratio)} ${ingredient}`;
  });
}

function showRecipe(trigger) {
  openRecipe = recipeById.get(trigger.dataset.recipe);
  recipeTrigger = trigger;
  portions = openRecipe.servings;
  const photo = document.querySelector('#detail-photo');
  photo.removeAttribute('style');
  photo.toggleAttribute('data-hero', !openRecipe.photo);
  if (openRecipe.photo) {
    const [x, y] = openRecipe.photo;
    photo.style.setProperty('--photo-x', `${x}%`);
    photo.style.setProperty('--photo-y', `${y}%`);
  }
  document.querySelector('#detail-title').textContent = openRecipe.title;
  document.querySelector('#detail-meta').textContent = `${cuisines[openRecipe.category]} · ${openRecipe.minutes} min`;
  document.querySelector('#detail-description').textContent = openRecipe.description;
  document.querySelector('#step-list').innerHTML = openRecipe.steps.map(step => `<li>${step}</li>`).join('');
  ingredientList.innerHTML = openRecipe.ingredients.map(() => '<li><label><input type="checkbox"><span></span></label></li>').join('');
  updatePortions();
  paintFavorite(detailFavorite, openRecipe);
  dialog.showModal();
  dialog.scrollTop = 0;
}

document.addEventListener('click', event => {
  const navigation = event.target.closest('a[data-go]');
  if (navigation && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    navigate(navigation.hash);
    return;
  }

  const recipe = event.target.closest('[data-recipe]');
  if (recipe) showRecipe(recipe);

  const favorite = event.target.closest('[data-favorite]');
  if (favorite) changeFavorite(favorite);
});

window.addEventListener('hashchange', () => updateLocation());
window.addEventListener('popstate', () => updateLocation());
search.addEventListener('input', renderCatalog);
filters.forEach(button => button.addEventListener('click', () => {
  setCategory(button.dataset.category);
  renderCatalog();
}));

emptyAction.addEventListener('click', () => {
  if (favoritesView && favoriteIds.size === 0) {
    navigate('#recettes');
    return;
  }
  search.value = '';
  setCategory('all');
  renderCatalog();
  search.focus();
});

lessPortions.addEventListener('click', () => {
  portions -= 1;
  updatePortions();
});
morePortions.addEventListener('click', () => {
  portions += 1;
  updatePortions();
});
document.querySelector('#close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});
dialog.addEventListener('close', () => {
  const replacement = grid.querySelector(`[data-recipe="${openRecipe.id}"]`);
  const target = recipeTrigger.isConnected ? recipeTrigger : replacement || catalogTitle;
  target.focus({ preventScroll: true });
});

renderCatalog();
updateLocation();
