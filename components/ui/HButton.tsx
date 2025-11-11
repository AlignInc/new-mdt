import React from 'react';
import { Button as HeroButton, type ButtonProps as HeroButtonProps } from '@heroui/react';

export interface HButtonProps extends Omit<HeroButtonProps, 'onPress'> {
  onClick?: (() => void) | React.MouseEventHandler<HTMLButtonElement>;
  onPress?: () => void;
}

export const HButton: React.FC<HButtonProps> = ({ onClick, onPress, children, ...rest }) => {
  const handlePress = React.useCallback(() => {
    if (typeof onClick === 'function') {
      try {
        // Support both (() => void) and (e) => void signatures
        (onClick as any)();
      } catch {}
    }
    if (typeof onPress === 'function') {
      onPress();
    }
  }, [onClick, onPress]);

  return (
    <HeroButton {...(rest as any)} onPress={handlePress}>
      {children}
    </HeroButton>
  );
};

export default HButton;

