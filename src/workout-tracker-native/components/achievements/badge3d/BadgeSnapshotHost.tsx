import React, { useEffect, useState } from 'react';
import { onSnapshotWork } from './snapshots';

/**
 * Mounted once at the app's root. Draws nothing until a badge asks for its
 * 3D picture, then mounts the renderer, which stays for the session. The
 * renderer is required only then, so three loads only once badges are shown.
 */
export default function BadgeSnapshotHost() {
  const [needed, setNeeded] = useState(false);
  useEffect(() => {
    if (needed) return;
    return onSnapshotWork(() => setNeeded(true));
  }, [needed]);
  if (!needed) return null;
  const SnapshotRenderer = require('./SnapshotRenderer').default as React.ComponentType;
  return <SnapshotRenderer />;
}
