import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { radii, spacing, useTheme } from '@/core/theme';
import { Button, Card, Text } from '@/core/ui';
import { formatStatsDuration, useStats } from '@/features/stats';
import { clearStatsTestData, seedStatsSessions } from './seedStatsData';

/**
 * Developer playground card for inspecting live useStats output and seeding
 * 30 days of deterministic sessions.
 */
export function StatsPlaygroundCard(): React.JSX.Element {
  const { tokens } = useTheme();
  const stats = useStats();
  const [message, setMessage] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const handleSeed30Days = async () => {
    setBusy(true);
    try {
      const res = await seedStatsSessions();
      setMessage(
        `Seeded ${res.sessionsInserted} sessions (${formatStatsDuration(res.totalSeededSecs)}, ${res.totalSeededSecs}s) across [${res.subjectNames.join(', ')}]`,
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleClearAll = async () => {
    setBusy(true);
    try {
      await clearStatsTestData();
      setMessage('Cleared sessions and cards.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.card}>
      <Text variant="heading" color="text" style={styles.title}>
        Stats playground
      </Text>
      <Text variant="caption" color="textMuted" style={styles.subtitle}>
        Live useStats JSON & 30-day deterministic seeder
      </Text>

      <View style={styles.spacerSm} />

      <View style={styles.buttonRow}>
        <View style={styles.flex}>
          <Button
            title="Seed 30 days"
            variant="primary"
            disabled={busy}
            onPress={handleSeed30Days}
            accessibilityLabel="Seed 30 days of fake sessions"
          />
        </View>
        <View style={styles.gap} />
        <View style={styles.flex}>
          <Button
            title="Clear stats data"
            variant="ghost"
            disabled={busy}
            onPress={handleClearAll}
            accessibilityLabel="Clear stats sessions and cards"
          />
        </View>
      </View>

      {message ? (
        <Text variant="caption" color="primary" style={styles.message}>
          {message}
        </Text>
      ) : null}

      <View style={styles.spacerMd} />

      <View
        style={[
          styles.jsonBox,
          { backgroundColor: tokens.colors.surfaceAlt, borderRadius: radii.sm },
        ]}
      >
        <Text variant="caption" color="textMuted">
          Formatted week total: {formatStatsDuration(stats.weekTotalSecs)} |
          Total: {formatStatsDuration(stats.tiles.totalFocusedSecs)}
        </Text>
        <Text
          variant="caption"
          color="text"
          style={styles.mono}
          accessibilityLabel="Stats JSON output"
        >
          {JSON.stringify(stats, null, 2)}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  title: {
    marginBottom: spacing.xs,
  },
  subtitle: {
    marginBottom: spacing.md,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flex: {
    flex: 1,
  },
  gap: {
    width: spacing.sm,
  },
  spacerSm: {
    height: spacing.xs,
  },
  spacerMd: {
    height: spacing.md,
  },
  message: {
    marginTop: spacing.sm,
  },
  jsonBox: {
    padding: spacing.sm,
    gap: spacing.xs,
  },
  mono: {
    fontFamily: 'monospace',
  },
});
