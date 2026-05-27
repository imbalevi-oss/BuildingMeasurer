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
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ProjectViewHolder {
        val view = LayoutInflater.from(parent.context)
            .inflate(R.layout.item_project, parent, false)
        return ProjectViewHolder(view)
    }

    override fun onBindViewHolder(holder: ProjectViewHolder, position: Int) {
        val project = projects[position]
        holder.textProjectName.text = project.name
        holder.textRoomsCount.text = holder.itemView.context.getString(
            R.string.rooms_count,
            project.rooms.size
        )

        holder.itemView.setOnClickListener {
            onProjectClick(project.id)
        }

        holder.itemView.setOnLongClickListener {
            onProjectLongClick(project.id)
            true
        }
    }

    override fun getItemCount() = projects.size

    fun updateProjects(newProjects: List<ProjectDto>) {
        projects = newProjects
        notifyDataSetChanged()
    }
}