import {View} from 'react-native';
import {Host} from '@expo/ui/swift-ui';
import {SwiftSymbol} from './SwiftSymbol';
import type {AnimatedSymbolProps} from './AnimatedSymbol.types';

/** Decorative: the control or text beside it carries the label. */
export function AnimatedSymbol({fallback:_fallback,...symbol}:AnimatedSymbolProps){
 return <View pointerEvents="none" accessible={false} accessibilityElementsHidden><Host matchContents colorScheme="dark"><SwiftSymbol {...symbol}/></Host></View>;
}
