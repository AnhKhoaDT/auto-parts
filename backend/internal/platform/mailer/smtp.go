package mailer

import (
	"fmt"
	"net/mail"
	"net/smtp"
	"strings"
)

// SMTPMailer sends transactional emails using Go's standard net/smtp library.
type SMTPMailer struct {
	Host string
	Port string
	User string
	Pass string
	From string
}

// NewSMTPMailer creates an SMTPMailer instance from environment settings.
func NewSMTPMailer(host, port, user, pass, from string) *SMTPMailer {
	if port == "" {
		port = "587"
	}
	if from == "" {
		from = user
	}
	return &SMTPMailer{
		Host: strings.TrimSpace(host),
		Port: strings.TrimSpace(port),
		User: strings.TrimSpace(user),
		Pass: strings.TrimSpace(pass),
		From: strings.TrimSpace(from),
	}
}

// IsConfigured reports whether minimum SMTP credentials are present.
func (m *SMTPMailer) IsConfigured() bool {
	return m != nil && m.Host != "" && m.User != "" && m.Pass != ""
}

// SendNotification delivers a transactional HTML email.
func (m *SMTPMailer) SendNotification(toEmail, subject, htmlBody string) error {
	if !m.IsConfigured() {
		return fmt.Errorf("smtp mailer is not configured")
	}
	headers := []string{
		fmt.Sprintf("From: %s", m.From),
		fmt.Sprintf("To: %s", toEmail),
		fmt.Sprintf("Subject: %s", subject),
		"MIME-Version: 1.0",
		`Content-Type: text/html; charset="UTF-8"`,
	}
	msg := []byte(strings.Join(headers, "\r\n") + "\r\n\r\n" + htmlBody)
	envelopeFrom := m.User
	if parsed, err := mail.ParseAddress(m.From); err == nil && parsed.Address != "" {
		envelopeFrom = parsed.Address
	}
	auth := smtp.PlainAuth("", m.User, m.Pass, m.Host)
	addr := fmt.Sprintf("%s:%s", m.Host, m.Port)
	if err := smtp.SendMail(addr, auth, envelopeFrom, []string{toEmail}, msg); err != nil {
		return fmt.Errorf("send smtp mail: %w", err)
	}
	return nil
}

// SendPasswordResetOTP delivers a 6-digit password reset OTP email.
func (m *SMTPMailer) SendPasswordResetOTP(toEmail, otp string) error {
	if !m.IsConfigured() {
		return fmt.Errorf("smtp mailer is not configured")
	}

	subject := "Mã OTP khôi phục mật khẩu - Phụ Tùng Ô Tô KV"
	htmlBody := fmt.Sprintf(
		`<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
  <h2 style="color:#0f172a;margin:0 0 12px;">Khôi phục mật khẩu</h2>
  <p style="color:#475569;font-size:14px;line-height:1.6;">Mã OTP xác thực của bạn là:</p>
  <div style="font-size:28px;font-weight:700;letter-spacing:6px;color:#0284c7;background:#f0f9ff;padding:14px 20px;border-radius:8px;text-align:center;margin:16px 0;">%s</div>
  <p style="color:#64748b;font-size:12px;">Mã có hiệu lực trong 10 phút. Nếu bạn không yêu cầu đổi mật khẩu, vui lòng bỏ qua email này.</p>
</div>`,
		otp,
	)

	headers := []string{
		fmt.Sprintf("From: %s", m.From),
		fmt.Sprintf("To: %s", toEmail),
		fmt.Sprintf("Subject: %s", subject),
		"MIME-Version: 1.0",
		`Content-Type: text/html; charset="UTF-8"`,
	}
	msg := []byte(strings.Join(headers, "\r\n") + "\r\n\r\n" + htmlBody)

	envelopeFrom := m.User
	if parsed, err := mail.ParseAddress(m.From); err == nil && parsed.Address != "" {
		envelopeFrom = parsed.Address
	}

	auth := smtp.PlainAuth("", m.User, m.Pass, m.Host)
	addr := fmt.Sprintf("%s:%s", m.Host, m.Port)
	if err := smtp.SendMail(addr, auth, envelopeFrom, []string{toEmail}, msg); err != nil {
		return fmt.Errorf("send smtp mail: %w", err)
	}
	return nil
}
