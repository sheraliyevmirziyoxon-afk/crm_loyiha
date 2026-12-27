import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

@Injectable()
export class EmailService {
    private readonly logger = new Logger(EmailService.name);
    private readonly transporter: Transporter | null;
    private readonly from: string;
    private readonly logOtp: boolean;

    constructor(config: ConfigService) {
        const user = config.get<string>('SMTP_USER');
        const pass = config.get<string>('SMTP_PASS');
        this.from = config.get<string>('SMTP_FROM') || user || '';
        this.logOtp = config.get('OTP_LOG') === 'true';
        this.transporter = user && pass
            ? createTransport({
                host: config.get<string>('SMTP_HOST') || 'smtp.gmail.com',
                port: 465,
                secure: true,
                auth: { user, pass },
            })
            : null;
    }

    async sendOtp(email: string, code: string) {
        if (!this.transporter) {
            // Logni ko'ra oladigan odam parolni tiklab olmasligi uchun faqat ataylab yoqilganda yoziladi
            if (!this.logOtp) {
                throw new Error('SMTP_USER and SMTP_PASS are not configured');
            }
            this.logger.warn(`OTP code (OTP_LOG=true, development only): ${code}`);
            return;
        }

        await this.transporter.sendMail({
            from: this.from,
            to: email,
            subject: 'Tasdiqlash kodi',
            text: `Tasdiqlash kodi: ${code}\nKodni hech kimga bermang!`,
            html: `<h2>${code}</h2><p><b>Kodni hech kimga bermang!</b></p>`,
        });
    }
}
