import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { useAppStore } from '@/store/useAppStore';

export default function Index() {
  const onboardingComplete = useAppStore(
    (state) => state.businessProfile?.onboardingComplete,
  );

  useEffect(() => {
    if (onboardingComplete) {
      router.replace('/(tabs)');
    } else {
      router.replace('/onboarding');
    }
  }, [onboardingComplete]);

  return <View />;
}
