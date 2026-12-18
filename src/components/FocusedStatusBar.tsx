import React from 'react';
import { StatusBar, StatusBarProps } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

/**
 * A status bar style that applies only while its page is on screen.
 * Pages built ahead of time (see usePreloadServices) mount later than Home,
 * and a plain <StatusBar> on them would win over the page actually showing.
 */
export default function FocusedStatusBar(props: StatusBarProps) {
  return useIsFocused() ? <StatusBar {...props} /> : null;
}
