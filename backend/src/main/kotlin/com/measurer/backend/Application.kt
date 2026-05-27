package com.measurer.backend

import com.measurer.backend.models.*
import com.measurer.backend.repository.ProjectRepository
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import io.ktor.server.application.*
import io.ktor.server.engine.*
import io.ktor.server.netty.*
import io.ktor.server.plugins.contentnegotiation.*
import io.ktor.server.plugins.cors.routing.*
import io.ktor.server.plugins.statuspages.*
import io.ktor.server.request.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import io.ktor.server.staticcontent.*

fun main() {
    embeddedServer(Netty, port = 8080, host = "0.0.0.0") {
        configureServer()
    }.start(wait = true)
}

fun Application.configureServer() {
    install(ContentNegotiation) {
        json()
    }

    install(CORS) {
        anyHost()
        allowHeader(HttpHeaders.ContentType)
        allowMethod(HttpMethod.Get)
        allowMethod(HttpMethod.Post)
        allowMethod(HttpMethod.Delete)
        allowMethod(HttpMethod.Options)
    }

    install(StatusPages) {
        exception<Throwable> { call, cause ->
            call.respond(
                HttpStatusCode.InternalServerError,
                ApiResponse(success = false, message = cause.message)
            )
        }
    }

    routing {
        staticFiles("/", java.io.File("web"))

        route("/api") {
            get("/projects") {
                val projects = ProjectRepository.getAllProjects()
                call.respond(ApiResponse(success = true, data = projects))
            }

            post("/projects") {
                val request = call.receive<CreateProjectRequest>()
                val project = ProjectRepository.createProject(request.name)
                call.respond(HttpStatusCode.Created, ApiResponse(success = true, data = project))
            }

            delete("/projects/{id}") {
                val id = call.parameters["id"] ?: throw IllegalArgumentException("ID required")
                val deleted = ProjectRepository.deleteProject(id)
                if (deleted) {
                    call.respond(ApiResponse(success = true, message = "Project deleted"))
                } else {
                    call.respond(HttpStatusCode.NotFound, ApiResponse(success = false, message = "Project not found"))
                }
            }
        }
    }
}