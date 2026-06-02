package com.example.buildingmeasurer.adapter

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView
import com.example.buildingmeasurer.R
import com.example.buildingmeasurer.data.ProjectDto

class ProjectAdapter(
    private var projects: List<ProjectDto>,
    private val onProjectClick: (Int) -> Unit,
    private val onProjectLongClick: (Int) -> Unit
) : RecyclerView.Adapter<ProjectAdapter.ProjectViewHolder>() {

    class ProjectViewHolder(itemView: View) : RecyclerView.ViewHolder(itemView) {
        val textProjectName: TextView = itemView.findViewById(R.id.textProjectName)
        val textRoomsCount: TextView = itemView.findViewById(R.id.textRoomsCount)
        val textTotalArea: TextView = itemView.findViewById(R.id.textTotalArea)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ProjectViewHolder {
        val view = LayoutInflater.from(parent.context)
            .inflate(R.layout.item_project, parent, false)
        return ProjectViewHolder(view)
    }

    override fun onBindViewHolder(holder: ProjectViewHolder, position: Int) {
        // Безопасная проверка
        if (projects.isEmpty() || position >= projects.size) return

        val project = projects[position]
        if (project == null) return

        holder.textProjectName.text = project.name ?: "Без названия"

        val roomsCount = project.rooms?.size ?: 0
        holder.textRoomsCount.text = holder.itemView.context.getString(
            R.string.rooms_count, roomsCount
        )

        // Подсчет общей площади
        var totalArea = 0.0
        project.rooms?.forEach { room ->
            room.measurements?.values?.forEach { measurements ->
                totalArea += measurements.sumOf { it.area }
            }
        }
        holder.textTotalArea.text = String.format("Общая площадь: %.1f м²", totalArea)

        holder.itemView.setOnClickListener {
            onProjectClick(project.id)
        }

        holder.itemView.setOnLongClickListener {
            onProjectLongClick(project.id)
            true
        }
    }

    override fun getItemCount(): Int = projects?.size ?: 0

    fun updateProjects(newProjects: List<ProjectDto>) {
        projects = newProjects ?: emptyList()
        notifyDataSetChanged()
    }
}