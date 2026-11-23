import {map, OperatorFunction} from 'rxjs';
import {Page} from '../models/api.models';

/** List endpoints return either a plain array or a Spring page; callers always get an array. */
export function rows<T>(): OperatorFunction<T[] | Page<T>, T[]> {
  return map(value => Array.isArray(value) ? value : (value?.content ?? []));
}
