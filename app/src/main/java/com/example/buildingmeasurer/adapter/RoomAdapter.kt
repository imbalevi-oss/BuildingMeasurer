package com.example.buildingmeasurer.adapter

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView
import com.example.buildingmeasurer.R
import com.example.buildingmeasurer.data.RoomDto

class RoomAdapter(
    private var rooms: List<RoomDto>,
    private val onRoomClick: (Int, String) -> Unit,
    private val onRoomLongClick: (Int) -> Unit
) : RecyclerView.Adapter<RoomAdapter.RoomViewHolder>() {

    class RoomViewHolder(itemView: View) : RecyclerView.ViewHolder(itemView) {
        val textRoomName: TextView = itemView.findViewById(R.id.textRoomName)
        val textTotalArea: TextView = itemView.findViewById(R.id.textTotalArea)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RoomViewHolder {
        val view = LayoutInflater.from(parent.context)
            .inflate(R.layout.item_room, parent, false)
        return RoomViewHolder(view)
    }

    override fun onBindViewHolder(holder: RoomViewHolder, position: Int) {
        if (rooms.isEmpty() || position >= rooms.size) return

        val room = rooms[position] ?: return

        holder.textRoomName.text = room.name ?: "Без названия"

        // Считаем общую площадь
        var totalArea = 0.0
        room.measurements?.values?.forEach { measurements ->
            totalArea += measurements.sumOf { it.area }
        }

        holder.textTotalArea.text = "Общая площадь: ${String.format("%.1f", totalArea)} м²"

        holder.itemView.setOnClickListener {
            onRoomClick(room.id, room.name ?: "Помещение")
        }

        holder.itemView.setOnLongClickListener {
            onRoomLongClick(room.id)
            true
        }
    }

    override fun getItemCount(): Int = rooms.size

    fun updateRooms(newRooms: List<RoomDto>) {
        rooms = newRooms ?: emptyList()
        notifyDataSetChanged()
    }
}