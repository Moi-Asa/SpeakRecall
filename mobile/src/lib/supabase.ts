import 'react-native-url-polyfill/auto'
import {Platform} from 'react-native'
import {isRunningInExpoGo} from 'expo'
import * as SecureStore from 'expo-secure-store'
import * as ExpoCrypto from 'expo-crypto'
import {createClient} from '@supabase/supabase-js'
import {chunkedStorage} from './chunkedStorage'
import {validatePublicConfig} from './publicConfig'
import {installPkceCrypto} from './pkceCrypto'

export const apiUrl=process.env.EXPO_PUBLIC_API_BASE_URL??''
export const authUrl=process.env.EXPO_PUBLIC_SUPABASE_URL??''
const publicKey=process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY??''
export const configReady=validatePublicConfig(apiUrl,authUrl,publicKey,__DEV__)
export const isExpoGo=isRunningInExpoGo()
if(Platform.OS!=='web')installPkceCrypto()
const storage=chunkedStorage({getItemAsync:SecureStore.getItemAsync,deleteItemAsync:SecureStore.deleteItemAsync,setItemAsync:(key,value)=>SecureStore.setItemAsync(key,value,{keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY})},ExpoCrypto.randomUUID)
export const supabase=configReady?createClient(authUrl,publicKey,{auth:{flowType:'pkce',storage:Platform.OS==='web'?undefined:storage,persistSession:Platform.OS!=='web',autoRefreshToken:true,detectSessionInUrl:false}}):null
