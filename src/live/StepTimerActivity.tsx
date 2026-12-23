import { HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, monospacedDigit, padding } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity } from 'expo-widgets';

/**
 * What the lock screen and Dynamic Island show for the step in progress.
 * Times are epoch milliseconds: props cross into the widget extension as JSON.
 */
export type StepTimerProps = {
  /** e.g. "Knead" or "Stretch and fold, set 2 of 4". */
  title: string;
  /** e.g. "Step 2 of 7". */
  progress: string;
  /** e.g. "Next: Rest". */
  next: string;
  start: number;
  end: number;
};

/**
 * Layout for the Live Activity. The 'widget' directive turns this function into a string that
 * runs inside the widget extension, so it can only use its arguments and the SwiftUI components
 * and modifiers (which are globals there): no helpers or constants from this file.
 */
function StepTimer(props: StepTimerProps) {
  'widget';
  const accent = '#F97316';
  const interval = { lower: new Date(props.start), upper: new Date(props.end) };
  const timer = (size: number) => (
    <Text
      timerInterval={interval}
      countsDown
      modifiers={[font({ size, weight: 'bold', design: 'rounded' }), monospacedDigit(), foregroundStyle(accent)]}
    />
  );

  return {
    banner: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ all: 16 })]}>
        <HStack alignment="center" spacing={12}>
          <VStack alignment="leading" spacing={2}>
            <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
              {`🍕 ${props.progress}`}
            </Text>
            <Text modifiers={[font({ size: 18, weight: 'bold' })]}>{props.title}</Text>
          </VStack>
          <Spacer />
          {timer(34)}
        </HStack>
        <ProgressView timerInterval={interval} countsDown={false} modifiers={[foregroundStyle(accent)]} />
        <Text modifiers={[font({ size: 13 }), foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
          {props.next}
        </Text>
      </VStack>
    ),
    compactLeading: <Text>🍕</Text>,
    compactTrailing: (
      <Text
        timerInterval={interval}
        countsDown
        modifiers={[font({ size: 14, weight: 'semibold' }), monospacedDigit(), foregroundStyle(accent)]}
      />
    ),
    minimal: <Text>🍕</Text>,
    expandedLeading: (
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={[font({ size: 12 }), foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
          {props.progress}
        </Text>
        <Text modifiers={[font({ size: 16, weight: 'bold' })]}>{props.title}</Text>
      </VStack>
    ),
    expandedTrailing: timer(28),
    expandedBottom: (
      <VStack alignment="leading" spacing={6}>
        <ProgressView timerInterval={interval} countsDown={false} modifiers={[foregroundStyle(accent)]} />
        <Text modifiers={[font({ size: 13 }), foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
          {props.next}
        </Text>
      </VStack>
    ),
  };
}

export default createLiveActivity<StepTimerProps>('StepTimer', StepTimer);
