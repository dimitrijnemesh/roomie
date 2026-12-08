import { err } from '../common/swagger/api-error-examples';

export const BOOST_STATUS_EXAMPLES = {
  none: { summary: 'Бусту ще не було, ціна не визначена', value: { active: false, until: null, price: null } },
  active: { summary: 'Буст діє', value: { active: true, until: '2026-12-10T18:00:00.000Z', price: 99 } },
  expired: { summary: 'Буст закінчився', value: { active: false, until: '2026-11-20T18:00:00.000Z', price: 99 } },
};

export const BUY_BOOST_REQUEST_EXAMPLES = {
  week: { summary: 'Тиждень', value: { plan: 'week' } },
};

export const BOOST_ERRORS = {
  plan: err('VALIDATION_ERROR', 'Обери план: week', 'plan'),
};
