/** The slower part of a stay's page: description, amenities, host and rules. */

import React, { useState } from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { Text } from '../Text';
import { plural, StayDetails } from '../../api/stays.api';
import { BLUE, S } from './theme';
import { CustomLoader } from '../CustomLoader';

const ABOUT_SHOWN = 4; // paragraphs before "Read more"
const AMENITIES_SHOWN = 10;

type Props =
  | { state: 'loading' }
  | { state: 'failed'; onRetry: () => void }
  | { state: 'ready'; details: StayDetails };

export default function StayMore(props: Props) {
  const [allAbout, setAllAbout] = useState(false);
  const [allAmenities, setAllAmenities] = useState(false);

  if (props.state === 'loading') {
    return (
      <View style={styles.waiting}>
        <CustomLoader size={26} />
        <Text style={styles.waitingText}>Loading amenities, house rules and host…</Text>
      </View>
    );
  }
  if (props.state === 'failed') {
    return (
      <TouchableOpacity style={styles.waiting} onPress={props.onRetry} accessibilityRole="button">
        <Feather name="refresh-cw" size={16} color={BLUE.azure} />
        <Text style={styles.waitingText}>Could not load more about this stay. <Text style={styles.link}>Try again</Text></Text>
      </TouchableOpacity>
    );
  }

  const { details: d } = props;
  const about = allAbout ? d.about : d.about.slice(0, ABOUT_SHOWN);
  const amenities = allAmenities ? d.amenities : d.amenities.slice(0, AMENITIES_SHOWN);

  return (
    <View>
      {d.highlights.length > 0 && (
        <View style={styles.section}>
          {d.highlights.map((h) => (
            <View key={h.title} style={styles.highlight}>
              <View style={styles.highlightIcon}><Feather name="star" size={16} color={S.white} /></View>
              <View style={styles.flex}>
                <Text style={styles.highlightTitle}>{h.title}</Text>
                {!!h.text && <Text style={styles.highlightText}>{h.text}</Text>}
              </View>
            </View>
          ))}
        </View>
      )}

      {d.about.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.heading}>About this stay</Text>
          {about.map((p, i) => <Text key={i} style={styles.paragraph}>{p}</Text>)}
          {d.about.length > ABOUT_SHOWN && (
            <TouchableOpacity onPress={() => setAllAbout(!allAbout)} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.toggle}>{allAbout ? 'Show less' : 'Read more'}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {d.amenities.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.heading}>What this place offers</Text>
          <View style={styles.tags}>
            {amenities.map((a) => <View key={a} style={styles.tag}><Text style={styles.tagText}>{a}</Text></View>)}
          </View>
          {d.amenities.length > AMENITIES_SHOWN && (
            <TouchableOpacity onPress={() => setAllAmenities(!allAmenities)} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.toggle}>{allAmenities ? 'Show fewer' : `Show all ${d.amenities.length} amenities`}</Text>
            </TouchableOpacity>
          )}
          {d.missing.length > 0 && <Text style={styles.missing}>Not included: {d.missing.join(', ')}</Text>}
        </View>
      )}

      {d.host && (
        <View style={[styles.section, styles.host]}>
          <View style={styles.hostPhoto}>
            {d.host.photo
              ? <Image source={{ uri: d.host.photo }} style={StyleSheet.absoluteFill} />
              : <Text style={styles.hostInitial}>{d.host.name[0]}</Text>}
          </View>
          <View style={styles.flex}>
            <Text style={styles.hostName}>Hosted by {d.host.name}</Text>
            <Text style={styles.hostLine}>
              {[d.host.superhost && 'Superhost', d.host.years > 0 && `${plural(d.host.years, 'year')} hosting`].filter(Boolean).join(' · ')}
            </Text>
            {d.host.rating !== null && (
              <Text style={styles.hostLine}>★ {d.host.rating}{d.host.reviews ? ` · ${d.host.reviews.toLocaleString('en-IN')} reviews` : ''}</Text>
            )}
            {d.host.notes.map((n) => <Text key={n} style={styles.hostNote}>{n}</Text>)}
          </View>
        </View>
      )}

      {d.scores.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.heading}>What guests say</Text>
          <View style={styles.scores}>
            {d.scores.map((s) => (
              <View key={s.label} style={styles.score}>
                <View style={styles.scoreTop}>
                  <Text style={styles.scoreLabel}>{s.label}</Text>
                  <Text style={styles.scoreValue}>{s.score.toFixed(1)}</Text>
                </View>
                <View style={styles.bar}><View style={[styles.barFill, { width: `${(s.score / 5) * 100}%` }]} /></View>
              </View>
            ))}
          </View>
        </View>
      )}

      {d.rules.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.heading}>House rules</Text>
          {d.rules.map((r) => (
            <View key={r} style={styles.rule}>
              <View style={styles.dot} />
              <Text style={styles.ruleText}>{r}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 24, padding: 18, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.6)' },
  waitingText: { flex: 1, fontSize: 14, color: '#4A5470', lineHeight: 20 },
  link: { color: BLUE.azure, fontWeight: '600' },
  section: { marginTop: 26 },
  heading: { fontSize: 19, fontWeight: '600', color: S.ink, marginBottom: 12, letterSpacing: -0.3 },
  highlight: { flexDirection: 'row', gap: 14, marginBottom: 16 },
  highlightIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: BLUE.azure, alignItems: 'center', justifyContent: 'center' },
  highlightTitle: { fontSize: 15, fontWeight: '600', color: S.ink },
  highlightText: { fontSize: 14, color: '#4A5470', lineHeight: 20, marginTop: 2 },
  paragraph: { fontSize: 15, lineHeight: 23, color: '#2B3247', marginBottom: 8 },
  toggle: { fontSize: 15, fontWeight: '600', color: BLUE.azure, textDecorationLine: 'underline', marginTop: 4 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  tag: { backgroundColor: 'rgba(255,255,255,0.75)', borderRadius: 16, paddingHorizontal: 13, paddingVertical: 8 },
  tagText: { fontSize: 14, color: S.ink },
  missing: { fontSize: 13, color: '#5C6479', marginTop: 10, lineHeight: 19 },
  host: { flexDirection: 'row', gap: 16, padding: 18, borderRadius: 24, backgroundColor: BLUE.charcoal },
  hostPhoto: { width: 58, height: 58, borderRadius: 29, overflow: 'hidden', backgroundColor: BLUE.french, alignItems: 'center', justifyContent: 'center' },
  hostInitial: { fontSize: 22, fontWeight: '700', color: S.white },
  hostName: { fontSize: 17, fontWeight: '600', color: S.white },
  hostLine: { fontSize: 14, color: BLUE.icy, marginTop: 3 },
  hostNote: { fontSize: 13, color: '#C9D2E2', marginTop: 3 },
  scores: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  score: { width: '47%' },
  scoreTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  scoreLabel: { fontSize: 14, color: '#4A5470' },
  scoreValue: { fontSize: 14, fontWeight: '600', color: S.ink },
  bar: { height: 5, borderRadius: 3, backgroundColor: 'rgba(53,58,76,0.15)' },
  barFill: { height: 5, borderRadius: 3, backgroundColor: BLUE.french },
  rule: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: BLUE.french, marginTop: 8 },
  ruleText: { flex: 1, fontSize: 15, color: '#2B3247', lineHeight: 21 },
});
