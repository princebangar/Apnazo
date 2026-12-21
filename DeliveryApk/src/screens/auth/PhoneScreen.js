import React, { useState } from 'react';
import { View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { featureOn } from '../../utils/features';
import { LIMITS, validate } from '../../utils/inputRules';
import AppText from '../../components/AppText';
import Button from '../../components/Button';
import Field from '../../components/Field';
import { space } from '../../theme';
import { useAppConfig } from '../../context/AppConfigContext';
import { AuthScreen, Heading } from './authKit';

// The built-in line under the title names only the work this platform offers (Master > Feature flags).
const DEFAULT_TAGLINE = () => {
  const work = [featureOn('food') && 'Food', featureOn('qc') && 'Quick Commerce'].filter(Boolean);
  return work.length ? `Deliver ${work.join(' and ')} orders. Earn on every trip.` : 'Drive with us. Earn on every trip.';
};

export default function PhoneScreen({ initialPhone = '', onBack, onSent }) {
  const { loginImageUrl, tagline } = useAppConfig();
  const [phone, setPhone] = useState(initialPhone);
  const [touched, setTouched] = useState(false);
  const fieldError = touched ? validate.phone(phone) : '';

  // The code screen opens at once and asks for the code itself (AuthFlow), so nobody waits here on the network.
  const submit = () => {
    setTouched(true);
    if (!validate.phone(phone)) onSent(phone);
  };

  return (
    <AuthScreen
      hero={{ imageUrl: loginImageUrl, title: 'Delivery Partner', subtitle: tagline || DEFAULT_TAGLINE() }}
      onBack={onBack}
      lift
    >
      <Heading title="Log in or sign up" subtitle="Enter your mobile number. We will send a 6-digit code by SMS." style={{ marginBottom: space.lg }} />
      <Field
        label="Mobile number"
        value={phone}
        onChangeText={setPhone}
        kind="phone"
        required
        prefix="+91"
        placeholder="10-digit mobile number"
        textContentType="telephoneNumber"
        autoComplete="tel"
        error={fieldError}
        returnKeyType="done"
        onSubmitEditing={submit}
        style={{ marginBottom: space.lg }}
      />
      <Button title="Continue" onPress={submit} disabled={phone.length < LIMITS.phone} style={{ marginBottom: space.lg }} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <ShieldCheck size={16} color="#9CA3AF" />
        <AppText variant="small" color="textMuted" style={{ flex: 1, marginLeft: space.sm }}>Standard SMS charges may apply. New rider? You will be guided through registration after verifying.</AppText>
      </View>
    </AuthScreen>
  );
}
