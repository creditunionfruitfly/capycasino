import features from '../../data/flags.json' with { type: 'json' };

export function resortCastEnabled(query: URLSearchParams) {
  return query.get('flags')?.split(',').includes('resort-cast') ||
    features.flags.some(feature => feature.id === 'resort-cast' && feature.enabled);
}
