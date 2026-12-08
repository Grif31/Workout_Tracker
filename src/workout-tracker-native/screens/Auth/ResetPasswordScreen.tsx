import { useRef, useState } from 'react';
import {
  View,
  Text,
  type TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamsList } from '../../navigation/types';
import { AUTH } from '../../theme/authColors';
import { apiFetch } from '../../utils/api';
import AuthField from '../../components/AuthField';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { motionSpring } from '../../utils/motion';

type Props = NativeStackScreenProps<AuthStackParamsList, 'ResetPassword'>;

export default function ResetPasswordScreen({ navigation, route }: Props) {
  const { email } = route.params;

  const [step,        setStep]        = useState<1 | 2>(1);
  const [otp,         setOtp]         = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPw,   setConfirmPw]   = useState('');
  const [loading,     setLoading]     = useState(false);
  // Under the field it's about; `error` is left for what belongs to none (network, resend)
  const [codeError,    setCodeError]    = useState('');
  const [pwError,      setPwError]      = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [error,       setError]       = useState('');
  const [success,     setSuccess]     = useState(false);
  const [resending,   setResending]   = useState(false);
  const [resent,      setResent]      = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const checkAnim = useRef(new Animated.Value(0)).current;
  const confirmRef = useRef<TextInput>(null);

  const handleVerify = async () => {
    setError('');
    setCodeError('');
    if (otp.trim().length !== 6) {
      setCodeError('Enter the 6-digit code from your email.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch('/api/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp: otp.trim() }),
      });
      if (res.ok) {
        setOtpVerified(true);
        motionSpring(checkAnim, {
          toValue: 1,
          friction: 4,
          tension: 90,
          useNativeDriver: true,
        }).start();
        setTimeout(() => setStep(2), 900);
      } else {
        try {
          const data = await res.json();
          setCodeError(data.message || 'Invalid or expired code.');
        } catch {
          setCodeError('Invalid or expired code.');
        }
      }
    } catch {
      setError('Could not connect. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setCodeError('');
    setResent(false);
    setResending(true);
    try {
      const res = await apiFetch('/api/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        setResent(true);
        // The code in the field was from the previous email
        setOtp('');
      } else {
        // e.g. the rate limit: saying "sent" would leave them waiting for nothing
        const data = await res.json().catch(() => null);
        setError(data?.message || "Couldn't send a new code. Try again in a few minutes.");
      }
    } catch {
      setError('Could not connect. Please check your connection.');
    } finally {
      setResending(false);
    }
  };

  const handleReset = async () => {
    setError('');
    const pw = newPassword.length < 6 ? 'Password must be at least 6 characters.' : '';
    const confirm = !confirmPw ? 'Enter your new password again.'
      : !pw && newPassword !== confirmPw ? 'Passwords do not match.' : '';
    setPwError(pw);
    setConfirmError(confirm);
    if (pw || confirm) return;
    setLoading(true);
    try {
      const res = await apiFetch('/api/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp: otp.trim(), new_password: newPassword }),
      });
      if (res.ok) {
        setSuccess(true);
      } else {
        try {
          const data = await res.json();
          setError(data.message || 'Something went wrong.');
        } catch {
          setError('Something went wrong.');
        }
      }
    } catch {
      setError('Could not connect. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={AUTH.bg} />
        <View style={styles.successInner}>
          <View style={styles.iconCircle}>
            <Ionicons name="checkmark-circle" size={36} color={AUTH.accent} />
          </View>
          <Text style={styles.title}>Password Reset</Text>
          <Text style={styles.subtitle}>Sign in with your new password.</Text>
          <TouchableOpacity
            style={[styles.primaryBtn, styles.successBtn]}
            onPress={() => navigation.navigate('Login')}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Back to Log In</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={AUTH.bg} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.inner}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => {
              if (step === 2) {
                setStep(1);
                setError('');
                setPwError('');
                setConfirmError('');
                setOtpVerified(false);
                checkAnim.setValue(0);
              } else {
                navigation.goBack();
              }
            }}
          >
            <Ionicons name="arrow-back" size={24} color={AUTH.text} />
          </TouchableOpacity>

          <View style={styles.iconCircle}>
            {step === 1 && otpVerified ? (
              <Animated.View style={{ opacity: checkAnim, transform: [{ scale: checkAnim }] }}>
                <Ionicons name="checkmark-circle" size={40} color={AUTH.accent} />
              </Animated.View>
            ) : (
              <Ionicons
                name={step === 1 ? 'keypad-outline' : 'lock-closed-outline'}
                size={32}
                color={AUTH.accent}
              />
            )}
          </View>

          {step === 1 ? (
            <>
              <Text style={styles.title}>Enter Your Code</Text>
              <Text style={styles.subtitle}>
                We sent a 6-digit code to{' '}
                <Text style={{ color: AUTH.text, fontWeight: '600' }}>{email}</Text>.
              </Text>

              <AuthField
                label="Code"
                icon="keypad-outline"
                placeholder="6-digit code"
                error={codeError}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={6}
                returnKeyType="done"
                onSubmitEditing={handleVerify}
                value={otp}
                onChangeText={v => { setOtp(v); if (codeError) setCodeError(''); }}
                autoFocus
              />

              {!!error && <Text style={styles.errorText} accessibilityLiveRegion="polite">{error}</Text>}

              <TouchableOpacity
                style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
                onPress={handleVerify}
                disabled={loading || otpVerified}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>
                  {otpVerified ? 'Verified' : loading ? 'Verifying…' : 'Verify Code'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.resendRow} onPress={handleResend} disabled={resending || loading || otpVerified}>
                <Text style={styles.resendText}>Didn't receive a code? </Text>
                <Text style={[styles.resendText, { color: AUTH.accent }]}>
                  {resending ? 'Sending…' : resent ? 'Sent. Check your email' : 'Resend'}
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={[styles.title, { marginBottom: 36 }]}>New Password</Text>

              <AuthField
                label="New password"
                icon="lock-closed-outline"
                secret
                help="At least 6 characters"
                error={pwError}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => confirmRef.current?.focus()}
                value={newPassword}
                onChangeText={v => {
                  setNewPassword(v);
                  if (pwError) setPwError('');
                  // A mismatch is about both fields
                  if (confirmPw && confirmError) setConfirmError('');
                }}
                autoFocus
              />

              <AuthField
                ref={confirmRef}
                label="Confirm new password"
                icon="lock-closed-outline"
                secret
                error={confirmError}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="go"
                onSubmitEditing={handleReset}
                value={confirmPw}
                onChangeText={v => { setConfirmPw(v); if (confirmError) setConfirmError(''); }}
              />

              {!!error && <Text style={styles.errorText} accessibilityLiveRegion="polite">{error}</Text>}

              <TouchableOpacity
                style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
                onPress={handleReset}
                disabled={loading}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>
                  {loading ? 'Resetting…' : 'Reset Password'}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: AUTH.bg },
  inner:        { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: 40 },
  successInner: { flex: 1, paddingHorizontal: spacing.lg, justifyContent: 'center', alignItems: 'center' },

  backBtn: { alignSelf: 'flex-start', padding: spacing.xs, marginBottom: spacing.xl },

  iconCircle: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: AUTH.card, borderWidth: 1, borderColor: AUTH.border,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: spacing.lg, alignSelf: 'center',
  },

  title:     { fontSize: typography.fontSize.xxl, fontWeight: '700', color: AUTH.text, marginBottom: spacing.sm, textAlign: 'center' },
  subtitle:  { fontSize: 15, color: AUTH.subtext, textAlign: 'center', lineHeight: 22, marginBottom: 36 },
  errorText: { color: AUTH.danger, fontSize: typography.fontSize.sm, marginBottom: spacing.sm, textAlign: 'center' },

  primaryBtn:         { backgroundColor: AUTH.accent, borderRadius: 14, paddingVertical: spacing.md, alignItems: 'center', marginTop: spacing.sm },
  successBtn:         { alignSelf: 'stretch', marginTop: spacing.lg },
  primaryBtnDisabled: { opacity: 0.6 },
  primaryBtnText:     { fontSize: typography.fontSize.md, fontWeight: '700', color: '#000' },

  resendRow:  { flexDirection: 'row', justifyContent: 'center', marginTop: 20 },
  resendText: { fontSize: typography.fontSize.sm, color: AUTH.subtext },
});
