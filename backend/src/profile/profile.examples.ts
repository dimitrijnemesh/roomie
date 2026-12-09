import { err } from '../common/swagger/api-error-examples';
import { MAX_AGE, MIN_AGE } from './age';
import { MAX_PHOTOS } from './photos.service';

export const PROFILE_ERRORS = {
  budget: err('VALIDATION_ERROR', 'Бюджет «від» не може бути більшим за «до»', 'looking'),
  birthDateInvalid: err('VALIDATION_ERROR', 'Такої дати не існує — перевір день і місяць', 'birthDate', 'VALIDATION_ERROR (birthDate: немає такої дати)'),
  age: err('VALIDATION_ERROR', `Roomie — для студентів від ${MIN_AGE} до ${MAX_AGE} років`, 'birthDate', 'VALIDATION_ERROR (birthDate: вік)'),
  faculty: err('VALIDATION_ERROR', 'Обери факультет зі списку свого вишу', 'faculty'),
  specialty: err('VALIDATION_ERROR', 'Обери спеціальність зі списку цього факультету', 'specialty'),
  course: err('VALIDATION_ERROR', 'Для цього ступеня курс — від 1 до 4', 'course'),
  gender: err('VALIDATION_ERROR', 'Обери: male або female', 'gender'),
  photoRequired: err('PHOTO_REQUIRED', 'Обери фото', 'photo'),
  photoInvalid: err('PHOTO_INVALID', 'Це не схоже на фото. Підходять JPG, PNG або WEBP', 'photo'),
  tooManyPhotos: err('TOO_MANY_PHOTOS', `Максимум ${MAX_PHOTOS} фото`, 'photo'),
  photoTooBig: err('PAYLOAD_TOO_LARGE', 'Файл завеликий — максимум 5 МБ'),
  photoNotFound: err('PHOTO_NOT_FOUND', 'Фото не знайдено'),
  invalidOrder: err('INVALID_ORDER', 'Невірний порядок фото', 'ids'),
  userNotFound: err('USER_NOT_FOUND', 'Такого користувача немає'),
};
