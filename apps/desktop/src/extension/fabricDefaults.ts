import { BaseFabricObject } from 'fabric'

/**
 * Fabric 7 changed the default origin of every object from its top-left
 * corner to its center. Euclid positions objects by their top-left corner
 * (layout code, templates, saved projects), so keep fabric 6's defaults.
 *
 * Imported first in main.ts (and in the test setup) so it applies before any
 * object is created or loaded.
 */
BaseFabricObject.ownDefaults.originX = 'left'
BaseFabricObject.ownDefaults.originY = 'top'
