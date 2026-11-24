import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  type TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamsList } from '../../navigation/types';
import { useAuth } from '../../context/AuthContext';
import SocialAuthButtons from '../../components/SocialAuthButtons';
import { useSocialAuth } from '../../hooks/useSocialAuth';
import { AUTH } from '../../theme/authColors';
import AuthField from '../../components/AuthField';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { apiFetch } from '../../utils/api';

type Props = NativeStackScreenProps<AuthStackParamsList, 'Login'>;

export default function LoginScreen({ navigation }: Props) {
  const { login } = useAuth();
  const { handleApple, handleGoogle, googleAvailable } = useSocialAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword]     = useState('');
  const [idError, setIdError]       = useState('');
  const [pwError, setPwError]       = useState('');
  // A wrong password or a network failure belongs to neither field
  const [error, setError]           = useState('');
  const [loading, setLoading]       = useState(false);
  const passwordRef = useRef<TextInput>(null);

  const handleLogin = async () => {
    setError('');
    const missingId = !identifier.trim();
    const missingPw = !password;
    setIdError(missingId ? 'Enter your email or username.' : '');
    setPwError(missingPw ? 'Enter your password.' : '');
    if (missingId || missingPw) return;
    setLoading(true);
    try {
      const res = await apiFetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = await res.json();
      if (res.ok) {
        await login(data, data.access_token, data.refresh_token);
      } else {
        setError(data.message || 'Invalid credentials.');
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={AUTH.bg} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Back */}
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.navigate('Welcome')} accessibilityLabel="Go back">
            <Ionicons name="arrow-back" size={24} color={AUTH.text} />
          </TouchableOpacity>

          {/* Header */}
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>Sign in to continue</Text>

          <AuthField
            label="Email or username"
            icon="person-outline"
            error={idError}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
            value={identifier}
            onChangeText={v => { setIdentifier(v); if (idError) setIdError(''); }}
          />

          <AuthField
            ref={passwordRef}
            label="Password"
            icon="lock-closed-outline"
            secret
            error={pwError}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={handleLogin}
            value={password}
            onChangeText={v => { setPassword(v); if (pwError) setPwError(''); }}
          />

          {/* Forgot password */}
          <TouchableOpacity
            style={styles.forgotRow}
            onPress={() => navigation.navigate('ForgotPassword')}
          >
            <Text style={styles.forgotText}>Forgot Password?</Text>
          </TouchableOpacity>

          {!!error && <Text style={styles.errorText} accessibilityLiveRegion="polite">{error}</Text>}

          {/* Log In button */}
          <TouchableOpacity
            style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>{loading ? 'Signing in…' : 'Log In'}</Text>
          </TouchableOpacity>

          {/* Social */}
          <SocialAuthButtons
            onApple={handleApple}
            onGoogle={handleGoogle}
            google={googleAvailable}
            label="or continue with"
          />

          {/* Sign up link */}
          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Don't have an account?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Signup')}>
              <Text style={styles.footerLink}> Sign Up</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: AUTH.bg },
  scroll:    { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: 40 },

  backBtn: { marginBottom: 28, alignSelf: 'flex-start', padding: spacing.xs },

  title:    { fontSize: 30, fontWeight: '700', color: AUTH.text, marginBottom: 6 },
  subtitle: { fontSize: 15, color: AUTH.subtext, marginBottom: spacing.lg },

  errorText: {
    color: AUTH.danger,
    fontSize: typography.fontSize.sm,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },

  forgotRow: { alignItems: 'flex-end', marginTop: -spacing.xs, marginBottom: spacing.lg },
  forgotText: { color: AUTH.accent, fontSize: typography.fontSize.sm, fontWeight: '500' },

  primaryBtn: {
    backgroundColor: AUTH.accent,
    borderRadius: 14,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  primaryBtnDisabled: { opacity: 0.6 },
  primaryBtnText: { fontSize: typography.fontSize.md, fontWeight: '700', color: '#000' },

  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.lg },
  footerText: { fontSize: typography.fontSize.sm, color: AUTH.subtext },
  footerLink: { fontSize: typography.fontSize.sm, color: AUTH.accent, fontWeight: '600' },
});
