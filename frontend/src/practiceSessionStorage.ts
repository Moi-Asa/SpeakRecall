export * from '../../shared/domain/practiceSessionStorage.ts'
import type {StorageAccess} from './phraseStorage'
export const browserCheckpointStorage:StorageAccess={getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)}
