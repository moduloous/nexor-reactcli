import AsyncStorage from '@react-native-async-storage/async-storage';

// Remembers, per user, that the signup "connect Swiggy" step was skipped.
const key = (userId: string) => `swiggy_prompt_answered:${userId}`;

export async function hasAnsweredSwiggyPrompt(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(key(userId))) === '1';
  } catch {
    return false;
  }
}

export function markSwiggyPromptAnswered(userId: string) {
  AsyncStorage.setItem(key(userId), '1').catch(() => {});
}
