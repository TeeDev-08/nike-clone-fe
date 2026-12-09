'use client';

import styles from './index.module.scss';

export interface ErrorStateAction {
  label: string;
  onClick?: () => void;
  href?: string;
}

export interface ErrorStateDetails {
  summary: string;
  content: string;
}

export interface ErrorStateProps {
  /** Nhãn nhỏ phía trên tiêu đề, vd "LỖI 500". */
  eyebrow?: string;
  /** Mã lớn hiển thị trong khối tối bên trái, vd "500". Không truyền thì ẩn hẳn khối này. */
  code?: string;
  /** Nhãn nhỏ góc trên khối tối, vd "Server Error". */
  codeLabel?: string;
  title: string;
  description: string;
  primaryAction: ErrorStateAction;
  secondaryAction?: ErrorStateAction;
  details?: ErrorStateDetails;
}

const ErrorAction = ({
  action,
  className,
  withArrow,
}: {
  action: ErrorStateAction;
  className: string;
  withArrow?: boolean;
}) => {
  const content = (
    <>
      <span className={styles.buttonText}>{action.label}</span>
      {withArrow ? <span className={styles.buttonArrow} aria-hidden="true" /> : null}
    </>
  );

  if (action.href) {
    return (
      <a className={className} href={action.href}>
        {content}
      </a>
    );
  }

  return (
    <button className={className} type="button" onClick={action.onClick}>
      {content}
    </button>
  );
};

// Thiết kế chung cho mọi trạng thái lỗi (500 toàn cục hiện tại, error.tsx theo route sau này...) —
// cố ý KHÔNG dùng màu thương hiệu (hồng #da8687 dùng cho CTA/marketing bình thường), thay bằng tông
// đỏ/danger để tách bạch rõ đây là trạng thái lỗi. Không phụ thuộc antd/react-router-dom hay bất kỳ
// API riêng của Next.js (Link, router...) — an toàn dùng cả trong global-error.tsx (nơi Next không
// đảm bảo các API đó hoạt động bình thường).
export default function ErrorState({
  eyebrow,
  code,
  codeLabel,
  title,
  description,
  primaryAction,
  secondaryAction,
  details,
}: ErrorStateProps) {
  return (
    <div className={styles.wrapper}>
      <div className={styles.layout}>
        {code ? (
          <div className={styles.visual} aria-hidden="true">
            {codeLabel ? <div className={styles.codeLabel}>{codeLabel}</div> : null}
            <div className={styles.code}>{code}</div>
            <div className={`${styles.trace} ${styles.traceOne}`} />
            <div className={`${styles.trace} ${styles.traceTwo}`} />
          </div>
        ) : null}

        <div className={styles.content}>
          {eyebrow ? <div className={styles.eyebrow}>{eyebrow}</div> : null}
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.description}>{description}</p>

          <div className={styles.actions}>
            <ErrorAction action={primaryAction} className={styles.buttonPrimary} withArrow />
            {secondaryAction ? (
              <ErrorAction action={secondaryAction} className={styles.buttonSecondary} />
            ) : null}
          </div>

          {details ? (
            <details className={styles.details}>
              <summary>{details.summary}</summary>
              <pre>{details.content}</pre>
            </details>
          ) : null}
        </div>
      </div>
    </div>
  );
}
