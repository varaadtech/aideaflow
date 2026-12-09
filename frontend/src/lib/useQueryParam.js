'use client';
import { useSearchParams } from 'next/navigation';

/** Read one query-string value (e.g. the record id on …/view/?id=…). */
export function useQueryParam(name) {
  return useSearchParams().get(name);
}
