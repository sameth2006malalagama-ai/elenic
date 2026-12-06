// Scene Module Registry — instantiates fresh DOM-free LessonSceneModule instances by sceneId

import type { LessonSceneModule } from './types.ts';
import { WorkbenchDemoScene } from './workbenchDemoScene.ts';
import { Ch1CircuitScene } from './ch1CircuitScene.ts';
import { Ch23CircuitScene } from './ch23CircuitScene.ts';

export function createSceneForLesson(sceneId: string): LessonSceneModule {
  switch (sceneId) {
    case 'ch1-voltage':
      return new Ch1CircuitScene({ id: 'ch1-voltage', includeSwitch: true, includeResistor: true, ledColorHex: 0xe05a47 });
    case 'ch1-current-loop':
      return new Ch1CircuitScene({ id: 'ch1-current-loop', includeSwitch: true, includeResistor: true, ledColorHex: 0x2a9d8f });
    case 'ch1-ohms-law':
    case 'ch2-led-protect':
      return new Ch1CircuitScene({ id: sceneId, includeSwitch: false, includeResistor: true, ledColorHex: 0xe05a47 });
    case 'ch2-capacitor':
      return new Ch23CircuitScene('ch2-capacitor', 'capacitor');
    case 'ch2-divider':
      return new Ch23CircuitScene('ch2-divider', 'potentiometer');
    case 'ch3-transistor':
      return new Ch23CircuitScene('ch3-transistor', 'transistor');
    case 'ch3-logic-gates':
      return new Ch23CircuitScene('ch3-logic-gates', 'logic-gates');
    case 'ch3-pwm-timer':
      return new Ch23CircuitScene('ch3-pwm-timer', 'pwm-timer');
    default:
      return new WorkbenchDemoScene();
  }
}
