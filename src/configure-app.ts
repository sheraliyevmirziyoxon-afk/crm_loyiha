import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** main.ts va e2e testlar bir xil sozlama bilan ishlashi uchun. */
export function configureApp(app: INestApplication) {
    app.setGlobalPrefix('/api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.enableShutdownHooks();

    const config = new DocumentBuilder().setTitle('CRM API').addBearerAuth().build();
    SwaggerModule.setup('swagger', app, () => SwaggerModule.createDocument(app, config), {
        swaggerOptions: { persistAuthorization: true },
    });
}
