import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import argon from "argon2"
@Injectable()
export class UserSeeder implements OnModuleInit {
    constructor(private prisma: PrismaService) { }
    async onModuleInit() {
        const existSuperadmin = await this.prisma.staff.findFirst({
            where: {
                phone: "+998945080049"
            }
        })
        if (existSuperadmin) {
            Logger.log("✅ Superadmin alread exist")
        } else {
            await this.prisma.staff.create({
                data: {
                    fullname: "Sheraliyev Mirziyoxon",
                    phone: "+998945080049",
                    email: "sheraliyevmirziyoxon@gmail.com",
                    password: await argon.hash("mirziyoxon0049"),
                    role: "superadmin",
                    birthdate: new Date("2006-09-15"),
                    branch_id: null
                }
            })

            Logger.log("✅ Superadmin created")
        }

    }
}