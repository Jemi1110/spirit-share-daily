import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Group } from '@/hooks/useGroups';

/** Who can see a highlight: 'everyone', 'private' or the id of a group */
export type Audience = string;

const storageKey = (documentId: string) => `reader-audience-${documentId}`;

/** Who will see the new highlights in this book. Opening it from a group shares them with that group. */
export const useAudience = (documentId: string | undefined, bookGroups: Group[] | undefined) => {
  const [searchParams] = useSearchParams();
  const groupFromLink = searchParams.get('grupo');
  const [chosen, setChosen] = useState<Audience | null>(null);

  const saved = documentId ? localStorage.getItem(storageKey(documentId)) : null;
  const wanted = chosen || groupFromLink || saved || 'everyone';
  const isKnown = wanted === 'everyone' || wanted === 'private'
    || !bookGroups || bookGroups.some(group => group.id === wanted);

  const setAudience = useCallback((audience: Audience) => {
    setChosen(audience);
    if (documentId) localStorage.setItem(storageKey(documentId), audience);
  }, [documentId]);

  // After leaving a group, never share with more people than intended
  return { audience: isKnown ? wanted : 'private', setAudience };
};
