import { Router } from 'express';
import type pg from 'pg';
import { getAuth, requireAuth } from '../../middleware/authentication.js';
import { listAudit } from '../audit/audit.repository.js';
import type { Permission } from '../users/permissions.js';
import type { ChildrenService } from '../children/children.service.js';
import type { DocumentsService } from '../documents/documents.service.js';
import type { EmergencyService } from '../emergency/emergency.service.js';
import type { FinancesService } from '../finances/finances.service.js';
import type { GalleryService } from '../gallery/gallery.service.js';
import type { InsuranceService } from '../insurance/insurance.service.js';
import type { PropertyService } from '../property/property.service.js';
import type { VehiclesService } from '../vehicles/vehicles.service.js';
import type { SettingsService } from '../settings/settings.service.js';
import { todayIn } from '../settings/settings.service.js';
import * as repository from './dashboard.repository.js';

const BIRTHDAY_DAYS = 60;
const EXPIRY_DAYS = 90;
const ITEMS = 5;

/** Each part is included only if this person may see it. Missing parts are left out. */
export function dashboardRoutes(
  pool: pg.Pool,
  documents: DocumentsService,
  gallery: GalleryService,
  children: ChildrenService,
  insurance: InsuranceService,
  vehicles: VehiclesService,
  property: PropertyService,
  finances: FinancesService,
  emergency: EmergencyService,
  settings: SettingsService,
): Router {
  const router = Router();
  router.get('/', requireAuth, async (req, res) => {
    const auth = getAuth(req);
    const { familyId, permissions } = auth.user;
    const { modules, general } = settings.current;
    const may = (permission: Permission) => permissions.includes(permission);
    const today = todayIn(general.timezone);
    const soon = todayIn(general.timezone, EXPIRY_DAYS);

    const [
      members,
      identifications,
      documentParts,
      media,
      childParts,
      insuranceParts,
      vehicleParts,
      propertyParts,
      financeParts,
      emergencyParts,
      activity,
    ] = await Promise.all([
      may('members.view')
        ? repository.memberSummary(pool, familyId, today, BIRTHDAY_DAYS, ITEMS)
        : undefined,
      may('members.view') && may('members.identity')
        ? repository.expiringIdentifications(pool, familyId, soon, ITEMS)
        : undefined,
      may('documents.view') && modules.documents ? documents.summary(auth, soon, ITEMS) : undefined,
      may('gallery.view') && modules.gallery ? gallery.summary(auth, 6) : undefined,
      may('children.view') && modules.children ? children.summary(auth, soon, ITEMS) : undefined,
      may('insurance.view') && modules.insurance ? insurance.summary(auth, soon, ITEMS) : undefined,
      may('vehicles.view') && modules.vehicles ? vehicles.summary(auth, soon, ITEMS) : undefined,
      may('property.view') && modules.property ? property.summary(auth, soon, ITEMS) : undefined,
      may('finances.view') && modules.finances ? finances.summary(auth, soon, ITEMS) : undefined,
      may('emergency.view') && modules.emergency ? emergency.summary(auth, soon, ITEMS) : undefined,
      may('audit.view') ? listAudit(pool, familyId, { limit: ITEMS }) : undefined,
    ]);
    res.json({
      data: {
        members,
        identifications,
        documents: documentParts,
        gallery: media,
        children: childParts,
        insurance: insuranceParts,
        vehicles: vehicleParts,
        property: propertyParts,
        finances: financeParts,
        emergency: emergencyParts,
        activity,
      },
    });
  });
  return router;
}
