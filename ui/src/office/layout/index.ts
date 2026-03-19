// Derived from pixel-agents (MIT) - https://github.com/pablodelucca/pixel-agents
export type { CatalogEntryWithCategory, FurnitureCategory } from './furnitureCatalog.js';
export {
  FURNITURE_CATALOG,
  FURNITURE_CATEGORIES,
  getCatalogByCategory,
  getCatalogEntry,
} from './furnitureCatalog.js';
export {
  createDefaultLayout,
  deserializeLayout,
  getBlockedTiles,
  getSeatTiles,
  layoutToFurnitureInstances,
  layoutToSeats,
  layoutToTileMap,
  serializeLayout,
} from './layoutSerializer.js';
export { generateOfficeLayout } from './orgAutoLayout.js';
export { findPath, getWalkableTiles, isWalkable } from './tileMap.js';
