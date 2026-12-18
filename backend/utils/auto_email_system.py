import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from dotenv import load_dotenv
import os

# Load environment variables from .env file
load_dotenv()

# Email credentials
email = os.getenv("EMAIL")
password = os.getenv("EMAIL_PASSWORD")
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from datetime import datetime


def send_system_alert(
    sender_email: str,
    app_password: str,
    recipients: list[str],
    system_name: str,
    cart_name: str,
    error_title: str,
    error_details: str,
    action_hint: str = "Please review the system logs and service status as soon as possible.",
):
    subject = f"[System Alert] {system_name}: {error_title}"

    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>{subject}</title>
    </head>
    <body style="margin:0; padding:0; background-color:#f4f6f8; font-family:Arial, Helvetica, sans-serif; color:#1f2937;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f8; margin:0; padding:24px 0;">
        <tr>
          <td align="center">
            <table role="presentation" width="680" cellspacing="0" cellpadding="0" style="max-width:680px; width:100%; background:#ffffff; border-radius:14px; overflow:hidden; box-shadow:0 6px 24px rgba(0,0,0,0.08);">

              <tr>
                <td style="padding:32px 36px 18px 36px; font-size:15px; line-height:1.7;">
                  <p style="margin:0 0 16px 0;">Hello Admin Team,</p>

                  <p style="margin:0 0 16px 0;">
                    This is an automated alert from the team monitoring and maintaining
                    <strong>{system_name}</strong>.
                  </p>

                  <p style="margin:0 0 16px 0;">
                    Please review the details below.
                  </p>

                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0; border:1px solid #e5e7eb; border-radius:10px; overflow:hidden;">
                    <tr>
                      <td colspan="2" style="background-color:#f9fafb; padding:14px 18px; font-size:16px; font-weight:700; color:#111827;">
                        Alert Summary
                      </td>
                    </tr>
                    <tr>
                      <td style="width:180px; padding:14px 18px; border-top:1px solid #e5e7eb; color:#6b7280; font-weight:600;">System</td>
                      <td style="padding:14px 18px; border-top:1px solid #e5e7eb;">{system_name}</td>
                    </tr>
                    <tr>
                      <td style="padding:14px 18px; border-top:1px solid #e5e7eb; color:#6b7280; font-weight:600;">Cart Name</td>
                      <td style="padding:14px 18px; border-top:1px solid #e5e7eb;">{cart_name}</td>
                    </tr>
                    <tr>
                      <td style="padding:14px 18px; border-top:1px solid #e5e7eb; color:#6b7280; font-weight:600;">Issue</td>
                      <td style="padding:14px 18px; border-top:1px solid #e5e7eb;">{error_title}</td>
                    </tr>
                    <tr>
                      <td style="padding:14px 18px; border-top:1px solid #e5e7eb; color:#6b7280; font-weight:600;">Detected At</td>
                      <td style="padding:14px 18px; border-top:1px solid #e5e7eb;">{timestamp}</td>
                    </tr>
                  </table>

                  <div style="margin:24px 0 12px 0; font-size:16px; font-weight:700; color:#111827;">What happened</div>
                  <div style="background:#fff7ed; border-left:4px solid #f97316; padding:16px 18px; border-radius:8px; font-size:14px; line-height:1.7; white-space:pre-wrap;">
                    {error_details}
                  </div>

                  <div style="margin:24px 0 12px 0; font-size:16px; font-weight:700; color:#111827;">Requested action</div>
                  <div style="background:#eff6ff; border-left:4px solid #2563eb; padding:16px 18px; border-radius:8px; font-size:14px; line-height:1.7;">
                    {action_hint}
                  </div>

                  <p style="margin:24px 0 0 0;">
                    Thank you for your time and support.
                  </p>

                  <p style="margin:16px 0 0 0;">
                    Best regards,<br>
                    <strong>I2CU-ADAPT Monitoring</strong>
                  </p>
                </td>
              </tr>

              <tr>
                <td style="padding:18px 36px 28px 36px;">
                  <div style="font-size:12px; color:#6b7280; background:#f9fafb; border:1px solid #e5e7eb; border-radius:8px; padding:12px 14px;">
                    This email was sent manually from a personal account to ensure timely delivery of a critical system alert.
                  </div>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
    """

    msg = MIMEMultipart("alternative")
    msg["From"] = sender_email
    msg["To"] = ", ".join(recipients)
    msg["Subject"] = subject

    # Plain-text fallback
    plain_text = f"""Hello Admin Team,

This is an automated alert from the team monitoring and maintaining {system_name}.

Please review the details below.

System: {system_name}
Cart Name: {cart_name}
Issue: {error_title}
Detected At: {timestamp}

What happened:
{error_details}

Requested action:
{action_hint}

Thank you for your time and support.

Best regards,
I2CU-ADAPT Monitoring
"""

    msg.attach(MIMEText(plain_text, "plain"))
    msg.attach(MIMEText(html_content, "html"))

    smtp_server = "smtp.gmail.com"
    smtp_port = 587

    with smtplib.SMTP(smtp_server, smtp_port) as server:
        server.starttls()
        server.login(sender_email, app_password)
        server.sendmail(sender_email, recipients, msg.as_string())

    print("Alert email sent successfully.")


if __name__ == "__main__":
    send_system_alert(
        sender_email=email,
        app_password=password,
        recipients=["alerts@example.org"],
        system_name="RealTimeSystemMonitoring_I2CU-ADAPT",
        cart_name="bedside cart",
        error_title="Data pipeline failure on bedside cart",
        error_details=(
            "The monitoring system detected a major runtime issue.\n"
            "The depth pipeline stopped unexpectedly and data transfer may be incomplete.\n"
            "Please check the service status, recent logs, and pipeline health."
        ),
        action_hint="Please investigate the affected cart and confirm whether the data pipeline and transfer services are functioning normally.",
    )
