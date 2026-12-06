// Scene Module Registry — instantiates fresh DOM-free LessonSceneModule instances by sceneId

import type { LessonSceneModule } from './types.ts';
import { WorkbenchDemoScene } from './workbenchDemoScene.ts';
import { Ch1CircuitScene } from './ch1CircuitScene.ts';
import { Ch23CircuitScene } from './ch23CircuitScene.ts';
import { Ch4SensorScene } from './ch4SensorScene.ts';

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
    case 'ch4-ldr-light':
      return new Ch4SensorScene('ch4-ldr-light', 'ldr-light');
    case 'ch4-dc-motor':
      return new Ch4SensorScene('ch4-dc-motor', 'dc-motor');
    case 'ch4-motor-reverse':
      return new Ch4SensorScene('ch4-motor-reverse', 'motor-reverse');
    case 'ch4-piezo-buzzer':
      return new Ch4SensorScene('ch4-piezo-buzzer', 'piezo-buzzer');
    case 'ch4-fuse-protection':
      return new Ch4SensorScene('ch4-fuse-protection', 'fuse-protection');
    case 'ch4-night-light':
      return new Ch4SensorScene('ch4-night-light', 'night-light');
    case 'ch4-distance-alert':
      return new Ch4SensorScene('ch4-distance-alert', 'distance-alert');
    case 'ch4-sensor-capstone':
      return new Ch4SensorScene('ch4-sensor-capstone', 'sensor-capstone');
    default:
      return new WorkbenchDemoScene();
  }
}
