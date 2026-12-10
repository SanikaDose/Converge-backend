import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Team } from "./entities/team.entity";
import { Employee } from "./entities/employee.entity";
import { Project } from "./entities/project.entity";
import { Phase } from "./entities/phase.entity";
import { Task } from "./entities/task.entity";
import { Ticket } from "./entities/ticket.entity";
import { DashboardBaseline } from "./entities/dashboard-baseline.entity";
import { PhaseTemplate } from "./entities/phase-template.entity";
import { TaskTemplate } from "./entities/task-template.entity";
import { ProjectTemplate } from "./entities/project-template.entity";
import { MiscTask } from "./entities/misc-task.entity";
import { Notification } from "./entities/notification.entity";
import { ScrumEntry } from "./entities/scrum-entry.entity";
import { AuthModule } from "./auth/auth.module";\

import { ProjectTemplatesModule } from "./project-templates/project-templates.module";
import { EmployeesModule } from "./employees/employees.module";
import { ProjectsModule } from "./projects/projects.module";
import { TicketsModule } from "./tickets/tickets.module";
import { TeamPerformanceModule } from "./team-performance/team-performance.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { MiscTasksModule } from "./misc-tasks/misc-tasks.module";
import { NotificationFeedModule } from "./notification-feed/notification-feed.module";
import { ScrumModule } from "./scrum/scrum.module";
import { SeedModule } from "./seed/seed.module";
import { HealthController } from "./health/health.controller";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({
      type: "postgres",
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      // Which Postgres schema the tables live in. Defaults to "public"; set
      // DB_SCHEMA=pmt_converge on the hosted DB where the schema was renamed.
      schema: process.env.DB_SCHEMA || "public",
      // Hosted Postgres (Render, Railway, Neon, Supabase) requires TLS

      ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
      entities: [Team, Employee, Project, Phase, Task, Ticket, DashboardBaseline, ProjectTemplate, PhaseTemplate, TaskTemplate, MiscTask, Notification, ScrumEntry],
      synchronize: process.env.DB_SYNCHRONIZE === "true",
      // node-postgres pool tuning. The DB is remote, so re-opening a connection
      // costs a full TLS+auth round trip (~1.5–2.5s) — and pg's default closes
      // idle connections after 10s, so a login/dashboard after any quiet spell
      // paid that reconnect every time (the "login is slow" symptom). Keeping
      // idle connections open (idleTimeoutMillis: 0) plus TCP keep-alive means
      // the pool stays warm and requests after idle reuse a live connection.
      extra: {
        max: 10,
        idleTimeoutMillis: 0,
        keepAlive: true,
      },
    }),
    AuthModule,
    ProjectTemplatesModule,
    EmployeesModule,
    ProjectsModule,
    TicketsModule,
    TeamPerformanceModule,
    DashboardModule,
    MiscTasksModule,
    NotificationFeedModule,
    ScrumModule,
    SeedModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
