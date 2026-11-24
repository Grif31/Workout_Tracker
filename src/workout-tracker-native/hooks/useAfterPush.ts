import { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';

// Past this, mount anyway: a screen that opens without a push (the first route of
// a stack, a test) never gets a transitionEnd.
const FALLBACK_MS = 600;

/**
 * False until this screen's push animation has finished. Native-stack runs the push
 * natively, so InteractionManager doesn't wait for it; a screen holds back its heavy
 * below-the-fold content on this, since mounting that mid-push froze the score
 * screens' entrance and count-up for ~400ms.
 */
export function useAfterPush(): boolean {
  const navigation = useNavigation();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setReady(true), FALLBACK_MS);
    const unsubscribe = navigation.addListener('transitionEnd' as any, (e: any) => {
      if (!e?.data?.closing) setReady(true);
    });
    return () => { clearTimeout(timer); unsubscribe(); };
  }, [navigation, ready]);
  return ready;
}
