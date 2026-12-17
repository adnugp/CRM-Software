import React, { useEffect, useState } from 'react';
import { isAppMode } from '@/hooks/use-app-mode';
import { useLocation } from 'react-router-dom';
import { HelpCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { helpTopicFor } from '@/config/page-help';

// "Seen" is remembered in this browser only (a convenience: if storage is
// blocked the guide may open again, which is harmless).
const seenKey = (uid: string, topicId: string) => `projectdesk.help.${uid}.${topicId}`;
const offKey = (uid: string) => `projectdesk.help.${uid}.off`;
const read = (key: string) => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};
const remember = (key: string) => {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // Storage blocked: nothing to do.
  }
};

/**
 * The "How this page works" button and its guide. Opens by itself the first
 * time someone visits a page, unless they turned that off.
 */
const PageHelp: React.FC = () => {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const topic = helpTopicFor(pathname, user?.role);
  const uid = user?.id ?? 'anon';
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // The phone app never opens guides by themselves: they cover the whole screen.
    if (topic && !isAppMode() && !read(offKey(uid)) && !read(seenKey(uid, topic.id))) setOpen(true);
  }, [topic, uid]);

  if (!topic) return null;

  // Mark it seen on closing, so a page that redraws its header while loading
  // doesn't swallow the guide before it was read.
  const close = () => {
    remember(seenKey(uid, topic.id));
    setOpen(false);
  };
  const turnOff = () => {
    remember(offKey(uid));
    close();
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 px-2 -ml-2 mt-1 text-primary hover:text-primary"
        onClick={() => setOpen(true)}
      >
        <HelpCircle className="h-4 w-4" />
        How this page works
      </Button>
      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-primary" />
              {topic.title}
            </DialogTitle>
            <DialogDescription>{topic.intro}</DialogDescription>
          </DialogHeader>
          <ol className="space-y-3">
            {topic.steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm text-foreground">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {i + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between sm:items-center">
            <button
              type="button"
              className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
              onClick={turnOff}
            >
              Don't open these guides by themselves
            </button>
            <Button onClick={close}>Got it</Button>
          </DialogFooter>
          <p className="text-xs text-muted-foreground">
            You can open this guide again any time with "How this page works" under the page title.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PageHelp;
