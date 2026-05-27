package com.example.buildingmeasurer

import android.os.Bundle
import android.widget.EditText
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.example.buildingmeasurer.adapter.MeasurementsExpandableAdapter
import com.example.buildingmeasurer.data.DataRepository
import com.example.buildingmeasurer.data.RoomDto
import com.example.buildingmeasurer.databinding.ActivityMeasurementsBinding
import kotlinx.coroutines.launch

class MeasurementsActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMeasurementsBinding
    private lateinit var adapter: MeasurementsExpandableAdapter
    private var projectId: Int = -1
    private var roomId: Int = -1
    private var currentRoom: RoomDto? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMeasurementsBinding.inflate(layoutInflater)
        setContentView(binding.root)

        projectId = intent.getIntExtra("project_id", -1)
        roomId = intent.getIntExtra("room_id", -1)

        if (savedInstanceState != null) {
            projectId = savedInstanceState.getInt("project_id", projectId)
            roomId = savedInstanceState.getInt("room_id", roomId)
        }

        if (projectId == -1 || roomId == -1) {
            finish()
            return
        }

        setupToolbar()
        loadRoomDetails()
    }

    override fun onResume() {
        super.onResume()
        loadRoomDetails()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putInt("project_id", projectId)
        outState.putInt("room_id", roomId)
    }

    private fun setupToolbar() {
        binding.toolbar.setNavigationOnClickListener {
            finish()
        }
    }

    private fun loadRoomDetails() {
        lifecycleScope.launch {
            val result = DataRepository.loadProjects()
            result.onSuccess { projects ->
                val project = projects.find { it.id == projectId }
                val room = project?.rooms?.find { it.id == roomId }

                if (project != null && room != null) {
                    currentRoom = room
                    binding.toolbar.title = "${room.name} - ${project.name}"

                    if (!::adapter.isInitialized) {
                        setupExpandableListView(room)
                    } else {
                        adapter.updateRoom(room)
                    }

                    updateTotalArea(room)
                }
            }.onFailure { error ->
                Toast.makeText(
                    this@MeasurementsActivity,
                    "Ошибка загрузки: ${error.message}",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
    }

    private fun setupExpandableListView(room: RoomDto) {
        adapter = MeasurementsExpandableAdapter(
            room = room,
            onAddMeasurement = { category ->
                showAddMeasurementDialog(category)
            },
            onDeleteMeasurement = { category, position ->
                val measurement = room.measurements[category]?.get(position)
                if (measurement != null) {
                    showDeleteMeasurementDialog(category, measurement.id)
                }
            }
        )

        binding.expandableListView.setAdapter(adapter)

        // Раскрываем все группы при загрузке
        for (i in 0 until adapter.groupCount) {
            binding.expandableListView.expandGroup(i)
        }

        // Обработка клика по замеру (дочерний элемент)
        binding.expandableListView.setOnChildClickListener { _, _, groupPosition, childPosition, _ ->
            val category = adapter.getCategoryForGroup(groupPosition)
            val measurement = room.measurements[category]?.get(childPosition)
            if (measurement != null) {
                showDeleteMeasurementDialog(category, measurement.id)
            }
            true
        }

        // Обработка клика по категории (группа) - раскрытие/сворачивание
        binding.expandableListView.setOnGroupClickListener { _, _, groupPosition, _ ->
            if (binding.expandableListView.isGroupExpanded(groupPosition)) {
                binding.expandableListView.collapseGroup(groupPosition)
            } else {
                binding.expandableListView.expandGroup(groupPosition)
            }
            true
        }
    }

    private fun showAddMeasurementDialog(category: String) {
        val dialogView = layoutInflater.inflate(R.layout.dialog_add_measurement, null)
        val editTextMaterial = dialogView.findViewById<EditText>(R.id.editTextMaterial)
        val editTextArea = dialogView.findViewById<EditText>(R.id.editTextArea)

        AlertDialog.Builder(this)
            .setTitle("Добавить замер - $category")
            .setView(dialogView)
            .setPositiveButton(R.string.create) { dialog, _ ->
                val material = editTextMaterial.text.toString().trim()
                val areaStr = editTextArea.text.toString().trim()

                if (material.isEmpty() || areaStr.isEmpty()) {
                    Toast.makeText(this, "Заполните все поля", Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }

                val area = areaStr.toDoubleOrNull()
                if (area == null || area <= 0) {
                    Toast.makeText(this, "Введите корректную площадь", Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }

                // Добавляем замер через API
                lifecycleScope.launch {
                    val result = DataRepository.addMeasurement(roomId, category, material, area)
                    result.onSuccess {
                        loadRoomDetails()
                        Toast.makeText(
                            this@MeasurementsActivity,
                            "Замер добавлен",
                            Toast.LENGTH_SHORT
                        ).show()
                    }.onFailure { error ->
                        Toast.makeText(
                            this@MeasurementsActivity,
                            "Ошибка: ${error.message}",
                            Toast.LENGTH_SHORT
                        ).show()
                    }
                }
                dialog.dismiss()
            }
            .setNegativeButton(R.string.cancel) { dialog, _ ->
                dialog.dismiss()
            }
            .create()
            .show()
    }

    private fun showDeleteMeasurementDialog(category: String, measurementId: Int) {
        AlertDialog.Builder(this)
            .setTitle(R.string.delete_measurement)
            .setMessage("Удалить этот замер?")
            .setPositiveButton(R.string.delete) { dialog, _ ->
                lifecycleScope.launch {
                    val result = DataRepository.deleteMeasurement(roomId, category, measurementId)
                    result.onSuccess {
                        loadRoomDetails()
                        Toast.makeText(
                            this@MeasurementsActivity,
                            "Замер удален",
                            Toast.LENGTH_SHORT
                        ).show()
                    }.onFailure { error ->
                        Toast.makeText(
                            this@MeasurementsActivity,
                            "Ошибка: ${error.message}",
                            Toast.LENGTH_SHORT
                        ).show()
                    }
                }
                dialog.dismiss()
            }
            .setNegativeButton(R.string.cancel) { dialog, _ ->
                dialog.dismiss()
            }
            .create()
            .show()
    }

    private fun updateTotalArea(room: RoomDto) {
        var totalArea = 0.0
        room.measurements.values.forEach { measurements ->
            totalArea += measurements.sumOf { it.area }
        }
        binding.textTotalArea.text = getString(R.string.total_area, String.format("%.1f", totalArea))
    }
}