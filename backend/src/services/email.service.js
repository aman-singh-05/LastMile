const nodemailer = require('nodemailer');

/**
 * @desc Creates a reusable Nodemailer transporter using Gmail SMTP (App Password)
 *       Configure EMAIL_USER and EMAIL_PASS in your .env file.
 *       For Gmail: enable 2FA and generate an App Password at
 *       https://myaccount.google.com/apppasswords
 */
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

/**
 * @name sendStatusUpdateEmail
 * @desc Sends an order status notification email to the customer
 * @param {string} toEmail - Customer's email address
 * @param {string} customerName - Customer's display name
 * @param {string} orderId - Order ID (short form shown in email)
 * @param {string} status - New delivery status
 * @param {string} [note] - Optional note (e.g. failure reason or reschedule date)
 */
async function sendStatusUpdateEmail(toEmail, customerName, orderId, status, note = '') {
    // Skip silently if email credentials are not configured
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.log(`[Email Service] Credentials not set — skipping email to ${toEmail}`);
        return;
    }

    const statusEmoji = {
        'Placed': '📦',
        'Assigned': '🚴',
        'Picked Up': '✅',
        'In Transit': '🚚',
        'Out for Delivery': '🏃',
        'Delivered': '🎉',
        'Failed': '❌',
        'Rescheduled': '🔄'
    };

    const emoji = statusEmoji[status] || '📬';
    const shortId = orderId.toString().slice(-8).toUpperCase();

    const noteBlock = note
        ? `<p style="margin:12px 0;padding:10px;background:#f8f9fa;border-left:4px solid #6c757d;border-radius:4px;font-size:14px;color:#555;">${note}</p>`
        : '';

    const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e0e0e0;border-radius:8px;overflow:hidden;">
      <div style="background:#1a1a2e;padding:20px 30px;">
        <h2 style="color:#ffffff;margin:0;font-size:20px;">LastMile Delivery Tracker</h2>
      </div>
      <div style="padding:30px;">
        <p style="color:#333;font-size:16px;">Hi <strong>${customerName}</strong>,</p>
        <p style="color:#333;font-size:15px;">Your order <strong>#${shortId}</strong> has been updated.</p>
        <div style="margin:20px 0;padding:16px 20px;background:#f0f4ff;border-radius:8px;text-align:center;">
          <span style="font-size:32px;">${emoji}</span>
          <p style="margin:8px 0 0;font-size:20px;font-weight:bold;color:#1a1a2e;">${status}</p>
        </div>
        ${noteBlock}
        <p style="color:#666;font-size:13px;margin-top:24px;">You can track your full delivery timeline by logging into your account.</p>
      </div>
      <div style="background:#f8f9fa;padding:16px 30px;text-align:center;">
        <p style="color:#999;font-size:12px;margin:0;">This is an automated message from LastMile Delivery Tracker.</p>
      </div>
    </div>
    `;

    const mailOptions = {
        from: `"LastMile Tracker" <${process.env.EMAIL_USER}>`,
        to: toEmail,
        subject: `${emoji} Order #${shortId} — ${status}`,
        html
    };

    try {
        await transporter.sendMail(mailOptions);
        console.log(`[Email Service] Status update email sent to ${toEmail} → ${status}`);
    } catch (err) {
        // Log error but don't crash the request — email is non-critical
        console.error(`[Email Service] Failed to send email to ${toEmail}:`, err.message);
    }
}

module.exports = { sendStatusUpdateEmail };
