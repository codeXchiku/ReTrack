import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '@/core/theme';
import { Button, TextField, type TextFieldRef } from '@/core/ui';
import { TODO_TITLE_MAX_LEN } from '../logic/todoRules';

export interface TodoComposerProps {
  onAdd: (title: string) => Promise<boolean>;
  disabled?: boolean;
}

/**
 * Bottom composer for adding top-level to-dos on today's screen while keeping the keyboard open.
 */
export function TodoComposer({
  onAdd,
  disabled = false,
}: TodoComposerProps): React.JSX.Element {
  const { tokens } = useTheme();
  const [title, setTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<TextFieldRef>(null);
  const lockRef = useRef(false);

  const handleSubmit = async () => {
    if (lockRef.current || disabled) {
      return;
    }
    lockRef.current = true;
    setSubmitting(true);
    try {
      const added = await onAdd(title);
      if (added) {
        setTitle('');
        inputRef.current?.focus();
      }
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  };

  const trimmedLen = title.trim().length;
  const tooLong = trimmedLen > TODO_TITLE_MAX_LEN;
  const canSend = trimmedLen > 0 && !tooLong && !disabled && !submitting;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: tokens.colors.background,
          borderTopColor: tokens.colors.border,
        },
      ]}
    >
      <View style={styles.inputWrap}>
        <TextField
          inputRef={inputRef}
          value={title}
          onChangeText={setTitle}
          placeholder="Add a to-do for today..."
          maxLength={TODO_TITLE_MAX_LEN}
          enforceMaxLength={false}
          error={tooLong ? `Maximum ${TODO_TITLE_MAX_LEN} characters` : undefined}
          returnKeyType="done"
          submitBehavior="submit"
          onSubmitEditing={handleSubmit}
          accessibilityLabel="New to-do title"
          style={styles.field}
        />
      </View>
      <Button
        title="Add"
        onPress={handleSubmit}
        disabled={!canSend}
        loading={submitting}
        accessibilityLabel="Add to-do"
        style={styles.sendButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  inputWrap: {
    flex: 1,
  },
  field: {
    marginBottom: 0,
  },
  sendButton: {
    minWidth: 72,
    height: 48,
  },
});
