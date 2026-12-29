import { el } from '../../utils/dom.js';
import { dateChip } from '../due-list/due-list.js';

export const nameOfVehicle = ({ brand, model }) => [brand, model].filter(Boolean).join(' ');
export const formatDistance = (kilometres) => `${kilometres.toLocaleString()}\u00a0km`;
export const plate = (number) => el('span', { class: 'plate' }, number);

/** By date or by distance, whichever is known. */
export function serviceChip({ serviceDueOn, serviceDueMileage, mileageReached }) {
  if (mileageReached) return el('span', { class: 'chip urgent' }, 'Distance reached');
  if (serviceDueOn || !serviceDueMileage) return dateChip(serviceDueOn);
  return el('span', { class: 'chip ok' }, `at ${formatDistance(serviceDueMileage)}`);
}

/** A vehicle with its plate and what has to be renewed. */
export function vehicleCard(vehicle, { showInsurance }) {
  const { id, registrationNumber, owner, year, currentMileage, archived } = vehicle;
  const details = [year, owner?.name, currentMileage !== null && formatDistance(currentMileage)];
  const row = (label, chip) => el('div', {}, el('dt', {}, label), el('dd', {}, chip));
  return el(
    'li',
    { class: 'vehicle' },
    el(
      'div',
      { class: 'vehicle-head' },
      el(
        'div',
        {},
        el('a', { class: 'person-link', href: `#/vehicles/${id}` }, nameOfVehicle(vehicle)),
        el('div', { class: 'person-line' }, details.filter(Boolean).join(' · ')),
      ),
      plate(registrationNumber),
    ),
    ...(archived
      ? []
      : [
          el(
            'dl',
            {},
            row('Road tax', dateChip(vehicle.roadTaxExpiresOn)),
            ...(showInsurance
              ? [
                  row(
                    'Insurance',
                    vehicle.policy && !vehicle.policy.dueOn
                      ? el('span', { class: 'chip ok' }, 'No end date')
                      : dateChip(vehicle.policy?.dueOn),
                  ),
                ]
              : []),
            row('Service', serviceChip(vehicle)),
          ),
        ]),
  );
}
