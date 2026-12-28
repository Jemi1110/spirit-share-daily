import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/** Goes to the element when the address asks for it, once what's above it has loaded */
export const useScrollToHash = <T extends HTMLElement>(target: string, isReady: boolean) => {
  const ref = useRef<T>(null);
  const { hash, key } = useLocation();
  useEffect(() => {
    if (isReady && hash === target) ref.current?.scrollIntoView();
  }, [isReady, hash, key, target]);
  return ref;
};
