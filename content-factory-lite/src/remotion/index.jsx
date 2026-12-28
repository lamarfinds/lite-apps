// Einstiegspunkt für den Export (Remotion-Bundle auf dem Server).
import { Composition, registerRoot } from 'remotion';
import { Main } from './Main.jsx';
import { projectMeta } from './meta.js';

const Root = () => (
  <Composition
    id="Main"
    component={Main}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={1}
    defaultProps={{ project: { format: '9:16', fps: 30, clips: [] }, mediaBase: '', mutedIds: [] }}
    calculateMetadata={({ props }) => projectMeta(props.project)}
  />
);

registerRoot(Root);
