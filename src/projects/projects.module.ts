import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Project } from "../entities/project.entity";
import { Phase } from "../entities/phase.entity";
import { Task } from "../entities/task.entity";
import { ProjectTemplatesModule } from "../project-templates/project-templates.module";
import { ProjectsController } from "./projects.controller";
import { ProjectsService } from "./projects.service";
import { GiteaService } from "../gitea/gitea.service";

@Module({
  imports: [TypeOrmModule.forFeature([Project, Phase, Task]), ProjectTemplatesModule],
  controllers: [ProjectsController],
  providers: [ProjectsService, GiteaService],
})
export class ProjectsModule {}
