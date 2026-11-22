import {Redirect} from 'expo-router';
import ComponentGallery from '../features/ComponentGallery';
export default function PreviewRoute(){return __DEV__?<ComponentGallery/>:<Redirect href="/"/>}
