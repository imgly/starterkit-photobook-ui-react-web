import classNames from 'classnames';
import type { ComponentProps } from 'react';
import classes from './AdjustmentsBarButton.module.css';

interface AdjustmentsBarButtonProps {
  children: React.ReactNode;
  isActive?: boolean;
  iconColor?: string;
  onClick?: () => void;
  ref?: ComponentProps<'button'>['ref'];
}

const AdjustmentsBarButton = ({
  children,
  isActive,
  iconColor,
  onClick,
  ref
}: AdjustmentsBarButtonProps) => {
  return (
    <button
      className={classNames(classes.wrapper, {
        [classes['wrapper--active']]: isActive
      })}
      onClick={onClick}
      style={{ color: iconColor }}
      ref={ref}
    >
      {children}
    </button>
  );
};
export default AdjustmentsBarButton;
