import { Image, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { placeholderColor, serif } from '../lib/theme';

/** Photo with an initials placeholder when there is none. */
export function Photo({ url, id, name, style, fontSize = 64 }: {
  url?: string; id: string; name: string; style?: StyleProp<ViewStyle>; fontSize?: number;
}) {
  if (url) {
    return <Image source={{ uri: url }} style={[{ backgroundColor: '#ddd' }, style as object]} resizeMode="cover" accessibilityLabel={`Photo of ${name}`} />;
  }
  const initials = name.split(/\s+/).map((s) => s[0]).join('').slice(0, 2).toUpperCase();
  return (
    <View style={[{ backgroundColor: placeholderColor(id), alignItems: 'center', justifyContent: 'center' }, style]}>
      <Text style={{ fontFamily: serif, fontSize, color: 'rgba(255,255,255,0.9)' }}>{initials || '?'}</Text>
    </View>
  );
}
