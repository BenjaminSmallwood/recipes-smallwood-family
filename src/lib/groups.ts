// Recipe groups: a recipe's category plus each of its tags.
// Used by the sidebar dropdowns and the filter buttons above the home page grid.

interface Groupable {
  data: { category: string; tags?: string[] };
}

export function groupsFor(recipe: Groupable): string[] {
  return [...new Set([recipe.data.category, ...(recipe.data.tags ?? [])])];
}

// Meal types and Family first, then the rest, then seasons in calendar order; anything new goes alphabetically after
const GROUP_ORDER = ["Dinner", "Dessert", "Family", "Quick", "Cozy", "Spring", "Summer", "Fall", "Winter"];

function rank(group: string): number {
  const i = GROUP_ORDER.indexOf(group);
  return i === -1 ? GROUP_ORDER.length : i;
}

export function sortGroups(groups: Iterable<string>): string[] {
  return [...new Set(groups)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
