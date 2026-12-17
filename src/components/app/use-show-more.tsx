import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

const PAGE = 20;

/** The first 20 items, then 20 more per tap; a new list starts from the top. */
export function useShowMore<T>(items: T[]) {
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [items]);
  const more = items.length > shown ? (
    <Button variant="outline" className="mt-3 h-12 w-full text-base" onClick={() => setShown(n => n + PAGE)}>
      Show {Math.min(PAGE, items.length - shown)} more
    </Button>
  ) : null;
  return { visible: items.slice(0, shown), more };
}
