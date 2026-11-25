import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import type { ExpoSpeechRecognitionModuleType } from 'expo-speech-recognition/build/ExpoSpeechRecognitionModule.types';

// A type-only package import keeps Expo Go working when the native module is absent.
export function deviceSpeechModule() {
  if (Platform.OS !== 'ios') return null;
  const module = requireOptionalNativeModule<ExpoSpeechRecognitionModuleType>('ExpoSpeechRecognition');
  return module?.supportsOnDeviceRecognition() ? module : null;
}

export {DeviceSpeechCapture,SPEECH_PERMISSION} from './deviceSpeechCapture';
