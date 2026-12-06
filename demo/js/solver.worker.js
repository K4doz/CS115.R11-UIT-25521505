// Off-main-thread solver: n = 1000 takes 0.1–0.7 s, which would freeze sliders and the brush.
import { solveScene } from './solve.js';

self.onmessage = (e) => {
  self.postMessage(solveScene(e.data));
};
