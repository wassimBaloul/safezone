import { useEffect, useState } from 'react';
import { session } from '@/api/session';

/** Token for authenticated <Image> requests (attachments are private; there are no public URLs). */
export function useAccessToken() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => { session.getAccess().then(setToken); }, []);
  return token;
}
