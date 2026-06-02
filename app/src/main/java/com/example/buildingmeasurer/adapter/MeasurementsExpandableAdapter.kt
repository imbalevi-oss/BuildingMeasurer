package com.example.buildingmeasurer.adapter

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.BaseExpandableListAdapter
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.TextView
import com.example.buildingmeasurer.R
import com.example.buildingmeasurer.data.RoomDto

class MeasurementsExpandableAdapter(
    private var room: RoomDto,
    private val onAddMeasurement: (String) -> Unit,
    private val onDeleteMeasurement: (String, Int) -> Unit
) : BaseExpandableListAdapter() {

    val categories = listOf("Пол", "Потолок", "Стены", "Окна", "Двери", "Кабель", "Канал")

    override fun getGroupCount(): Int = categories.size

    override fun getChildrenCount(groupPosition: Int): Int {
        val category = categories[groupPosition]
        val measurements = room.measurements ?: emptyMap()
        return measurements[category]?.size ?: 0
    }

    override fun getGroup(groupPosition: Int): String = categories[groupPosition]

    override fun getChild(groupPosition: Int, childPosition: Int): Any {
        val category = categories[groupPosition]
        val measurements = room.measurements ?: emptyMap()
        return measurements[category]?.get(childPosition) ?: ""
    }

    override fun getGroupId(groupPosition: Int): Long = groupPosition.toLong()

    override fun getChildId(groupPosition: Int, childPosition: Int): Long = childPosition.toLong()

    override fun hasStableIds(): Boolean = false

    override fun getGroupView(
        groupPosition: Int,
        isExpanded: Boolean,
        convertView: View?,
        parent: ViewGroup?
    ): View {
        val view = convertView ?: LayoutInflater.from(parent?.context)
            .inflate(R.layout.item_category_group, parent, false)

        val category = categories[groupPosition]
        val measurements = room.measurements ?: emptyMap()
        val categoryMeasurements = measurements[category] ?: emptyList()
        val totalArea = categoryMeasurements.sumOf { it.area }

        val imageIcon = view.findViewById<ImageView>(R.id.imageCategoryIcon)
        val textName = view.findViewById<TextView>(R.id.textCategoryName)
        val textArea = view.findViewById<TextView>(R.id.textCategoryArea)
        val buttonAdd = view.findViewById<ImageButton>(R.id.buttonAddMeasurement)

        val iconRes = when (category) {
            "Пол" -> R.drawable.ic_floor
            "Потолок" -> R.drawable.ic_ceiling
            "Стены" -> R.drawable.ic_walls
            "Окна" -> R.drawable.ic_windows
            "Двери" -> R.drawable.ic_doors
            "Кабель" -> R.drawable.ic_cable
            "Канал" -> R.drawable.ic_channel
            else -> R.drawable.ic_room
        }
        imageIcon.setImageResource(iconRes)

        textName.text = category
        textArea.text = if (categoryMeasurements.isNotEmpty()) {
            "${String.format("%.1f", totalArea)} м²"
        } else {
            ""
        }

        buttonAdd.setOnClickListener {
            onAddMeasurement(category)
        }

        return view
    }

    override fun getChildView(
        groupPosition: Int,
        childPosition: Int,
        isLastChild: Boolean,
        convertView: View?,
        parent: ViewGroup?
    ): View {
        val view = convertView ?: LayoutInflater.from(parent?.context)
            .inflate(R.layout.item_measurement_child, parent, false)

        val category = categories[groupPosition]
        val measurements = room.measurements ?: emptyMap()
        val measurement = measurements[category]?.get(childPosition)

        val textInfo = view.findViewById<TextView>(R.id.textMeasurementInfo)
        val textArea = view.findViewById<TextView>(R.id.textMeasurementArea)

        if (measurement != null) {
            textInfo.text = measurement.material
            textArea.text = "${measurement.area} м²"

            // Добавляем обработку долгого нажатия для удаления
            view.setOnClickListener {
                onDeleteMeasurement(category, measurement.id)
            }
        }

        return view
    }

    override fun isChildSelectable(groupPosition: Int, childPosition: Int): Boolean = true

    fun getCategoryForGroup(groupPosition: Int): String {
        return categories[groupPosition]
    }

    fun updateRoom(newRoom: RoomDto) {
        room = newRoom
        notifyDataSetChanged()
    }
}