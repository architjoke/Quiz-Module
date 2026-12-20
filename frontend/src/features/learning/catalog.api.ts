import { request } from '../../lib/http';
import type { CmaPart, Subject, Topic } from './learning.types';

export const listParts = () => request<CmaPart[]>('catalog/parts');

export const listSubjects = (partId: string) =>
  request<Subject[]>(`catalog/parts/${partId}/subjects`);

export const listTopics = (subjectId: string) =>
  request<Topic[]>(`catalog/subjects/${subjectId}/topics`);
