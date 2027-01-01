import './style.css';
import { App } from './core/App';
import { ui } from './core/ui';
import { progress } from './core/progress';
import { HubScene } from './scenes/HubScene';
import { TitleScene } from './scenes/TitleScene';
import { ZONES } from './content';

const root = document.getElementById('app')!;

ui.init(root);
const app = new App(root);
app.home = () => new HubScene(app);

ui.onHome(() => app.goHome());
ui.onReset(() => {
  progress.reset();
  location.reload();
});
ui.setStars(progress.total());

/** Jump straight into an activity by id (dev helper: ?play=math-count). */
function play(id: string): boolean {
  const activity = ZONES.flatMap((z) => z.activities).find((a) => a.id === id);
  if (activity) void app.go(activity.make(app));
  return !!activity;
}

const direct = new URLSearchParams(location.search).get('play');
if (!(direct && play(direct))) void app.go(new TitleScene(app));

// Handy for debugging in the browser console.
(window as unknown as { wonder: unknown }).wonder = { app, progress, play };
